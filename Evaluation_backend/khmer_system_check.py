"""
Whole-system check with Khmer test data. The data it creates STAYS in the database.

It drives every feature through the real API (Django + Oracle PL/SQL, no rollback):
accounts and login security, departments, users, profile and avatar, settings, forms,
review cycles, evaluations, scoring, calibration, approval, publishing, discussion and
goals, appeals, public surveys, reports, notifications and permissions.

Run on an empty database (only admin and the system setup):
    venv/bin/python khmer_system_check.py            # refuses if its users already exist
    venv/bin/python khmer_system_check.py --reset    # first deletes everything except admin

Every test account uses the password  Khmer@2026
"""
import os
import sys
import traceback
from contextlib import contextmanager
from datetime import date, timedelta
from decimal import Decimal

import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django.setup()

from django.conf import settings  # noqa: E402
from django.core.cache import cache  # noqa: E402
from django.core.files.uploadedfile import SimpleUploadedFile  # noqa: E402
from django.utils import timezone  # noqa: E402
from rest_framework.test import APIClient  # noqa: E402

from apps.accounts.models import User  # noqa: E402
from apps.cycles.models import AcademicPeriod, EvaluationCycle, EvaluationType  # noqa: E402
from apps.evaluations.models import Evaluation, EvaluationAnswer, EvaluationAssignment  # noqa: E402
from apps.forms.models import Competency, RatingScale, RatingScaleLevel  # noqa: E402
from apps.notifications.models import Notification  # noqa: E402
from apps.results.models import Appeal, EvaluationResult  # noqa: E402

settings.ALLOWED_HOSTS.append('testserver')  # the in-process API client's host name

PASSWORD = 'Khmer@2026'
ADMIN_PASSWORD = 'admin123'
API = '/api/v1'
TODAY = timezone.localdate()

# ---------------------------------------------------------------------------------------------
# Test bookkeeping
# ---------------------------------------------------------------------------------------------
RESULTS = []          # (section, label, ok, detail)
_section = ['']


def short(resp):
    data = getattr(resp, 'data', None)
    if data is None:
        return ''
    if isinstance(data, dict):
        return str(data.get('error') or data.get('detail') or data.get('message') or '')[:160]
    return ''


def check(label, ok, detail=''):
    RESULTS.append((_section[0], label, bool(ok), detail))
    print(f"   {'✅' if ok else '❌'} {label}" + (f"  — {detail}" if detail and not ok else ''))
    return bool(ok)


def expect(resp, code, label):
    check(label, resp.status_code == code, f"got {resp.status_code}, wanted {code}: {short(resp)}")
    return resp


@contextmanager
def section(km, en):
    _section[0] = f"{km} ({en})"
    print(f"\n━━ {km} · {en}")
    try:
        yield
    except Exception as exc:  # keep going: report the crash and move to the next feature
        tb = traceback.extract_tb(exc.__traceback__)[-1]
        check(f"section crashed: {type(exc).__name__}: {exc}"[:200], False, f"line {tb.lineno}")


_logins = {}


def login(username, password=PASSWORD):
    """A client signed in with a real JWT. One login per account: the API allows 5 a minute."""
    if (username, password) in _logins:
        return _logins[username, password]
    client = APIClient()
    resp = client.post(f'{API}/auth/login/', {'username': username, 'password': password}, format='json')
    if resp.status_code != 200:
        raise RuntimeError(f"login {username} failed: {resp.status_code} {short(resp)}")
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {resp.data['access']}")
    client.user_id = resp.data['user']['id']
    _logins[username, password] = client
    return client


S = {}  # everything created, by name

# ---------------------------------------------------------------------------------------------
# Khmer test data
# ---------------------------------------------------------------------------------------------
UNITS = [
    # key, code, English name, Khmer name, type, parent key
    ('uni', 'KH-UNI', 'University Head Office', 'ការិយាល័យកណ្តាលសាកលវិទ្យាល័យ', 'COMPANY', None),
    ('hr', 'KH-HR', 'Human Resources Office', 'ការិយាល័យធនធានមនុស្ស', 'DEPARTMENT', 'uni'),
    ('it', 'KH-FIT', 'Faculty of Information Technology', 'មហាវិទ្យាល័យព័ត៌មានវិទ្យា', 'FACULTY', 'uni'),
    ('soft', 'KH-SOFT', 'Software Engineering Department', 'ដេប៉ាតឺម៉ង់វិស្វកម្មកម្មវិធី', 'DEPARTMENT', 'it'),
    ('net', 'KH-NET', 'Computer Network Department', 'ដេប៉ាតឺម៉ង់បណ្តាញកុំព្យូទ័រ', 'DEPARTMENT', 'it'),
]
POSITIONS = [
    ('head', 'POS-HEAD', 'Head of Department', 'ប្រធានដេប៉ាតឺម៉ង់', 5),
    ('dev', 'POS-DEV', 'Software Developer', 'អ្នកអភិវឌ្ឍកម្មវិធី', 3),
    ('lect', 'POS-LECT', 'Lecturer', 'សាស្ត្រាចារ្យ', 4),
    ('hro', 'POS-HRO', 'HR Officer', 'មន្ត្រីធនធានមនុស្ស', 3),
]
# key, username, first, last, first_km, last_km, gender, type, roles, unit, position, manager key
PEOPLE = [
    ('hr', 'hr.sopheap', 'Sopheap', 'Chan', 'សុភាព', 'ចាន់', 'FEMALE', 'STAFF', ['HR', 'STAFF'], 'hr', 'hro', None),
    ('sysadm', 'admin.sothea', 'Sothea', 'Nhem', 'សុធា', 'ញ៉ែម', 'MALE', 'STAFF', ['HR'], 'hr', 'hro', None),
    ('vannak', 'mgr.vannak', 'Vannak', 'Meas', 'វណ្ណៈ', 'មាស', 'MALE', 'STAFF', ['MANAGER', 'STAFF'], 'soft', 'head', None),
    ('dara', 'sok.dara', 'Dara', 'Sok', 'ដារា', 'សុខ', 'MALE', 'STAFF', ['STAFF'], 'soft', 'dev', 'vannak'),
    ('bopha', 'chan.bopha', 'Bopha', 'Chan', 'បុប្ផា', 'ចាន់', 'FEMALE', 'STAFF', ['STAFF'], 'soft', 'dev', 'vannak'),
    ('pisey', 'keo.pisey', 'Pisey', 'Keo', 'ពិសី', 'កែវ', 'FEMALE', 'STAFF', ['STAFF'], 'soft', 'dev', 'vannak'),
    ('rithy', 'lim.rithy', 'Rithy', 'Lim', 'រិទ្ធី', 'លឹម', 'MALE', 'STAFF', ['STAFF'], 'soft', 'dev', 'vannak'),
    ('sokha', 'mgr.sokha', 'Sokha', 'Heng', 'សុខា', 'ហេង', 'MALE', 'STAFF', ['MANAGER', 'STAFF'], 'net', 'head', None),
    ('vichea', 'ouk.vichea', 'Vichea', 'Ouk', 'វិជ្ជា', 'អ៊ុក', 'MALE', 'STAFF', ['STAFF'], 'net', 'dev', 'sokha'),
    ('kosal', 'teacher.kosal', 'Kosal', 'Sin', 'កុសល', 'ស៊ិន', 'MALE', 'TEACHER', ['STAFF'], 'it', 'lect', None),
    ('sreyneang', 'student.sreyneang', 'Sreyneang', 'Pech', 'ស្រីនាង', 'ពេជ្រ', 'FEMALE', 'STUDENT', ['STAFF'], None, None, None),
]
REVIEW_TEAM = ['vannak', 'dara', 'bopha', 'pisey', 'rithy']

# Rating every evaluator gives (all four rating questions get the same value, so each
# evaluation's overall score equals it). (evaluator, evaluatee, relationship) -> rating
RATINGS = {
    ('vannak', 'vannak', 'SELF'): 4, ('dara', 'dara', 'SELF'): 4, ('bopha', 'bopha', 'SELF'): 5,
    ('pisey', 'pisey', 'SELF'): 3, ('rithy', 'rithy', 'SELF'): 4,
    ('vannak', 'dara', 'MANAGER'): 5, ('vannak', 'bopha', 'MANAGER'): 4,
    ('vannak', 'pisey', 'MANAGER'): 3, ('vannak', 'rithy', 'MANAGER'): 4,
    ('bopha', 'dara', 'PEER'): 4, ('pisey', 'dara', 'PEER'): 5, ('rithy', 'dara', 'PEER'): 4,
    ('dara', 'bopha', 'PEER'): 4, ('pisey', 'bopha', 'PEER'): 4, ('rithy', 'bopha', 'PEER'): 3,
    ('dara', 'pisey', 'PEER'): 3, ('bopha', 'pisey', 'PEER'): 3,  # rithy -> pisey stays unanswered
    ('dara', 'rithy', 'PEER'): 4, ('bopha', 'rithy', 'PEER'): 4, ('pisey', 'rithy', 'PEER'): 4,
    ('dara', 'vannak', 'SUBORDINATE'): 5, ('bopha', 'vannak', 'SUBORDINATE'): 4,
    ('pisey', 'vannak', 'SUBORDINATE'): 4, ('rithy', 'vannak', 'SUBORDINATE'): 5,
}
UNANSWERED = ('rithy', 'pisey', 'PEER')
WEIGHTS = {'SELF': 20, 'MANAGER': 50, 'PEER': 20, 'SUBORDINATE': 10}


def expected_score(person):
    """The cycle score PKG_EVALUATION should give: groups weighted, a group of anonymous
    answers left out while fewer than 3 people answered."""
    parts = {}
    for (evaluator, evaluatee, rel), rating in RATINGS.items():
        if evaluatee == person:
            parts.setdefault(rel, []).append(rating)
    num = den = 0
    for rel, values in parts.items():
        if rel in ('PEER', 'SUBORDINATE') and len(values) < 3:
            continue
        avg = round(sum(values) / len(values), 3)
        num += avg * WEIGHTS[rel]
        den += WEIGHTS[rel]
    return round(num / den, 3)


def grade(score):
    return 'A' if score >= 4.5 else 'B' if score >= 3.5 else 'C' if score >= 2.5 else 'D' if score >= 1.5 else 'E'


PNG_1PX = bytes.fromhex(
    '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489'
    '0000000d4944415478da63f8cfc0f01f0005000201a5b3a9b70000000049454e44ae426082'
)


# ---------------------------------------------------------------------------------------------
# The checks
# ---------------------------------------------------------------------------------------------
def run():
    anon = APIClient()

    with section("ប្រព័ន្ធ", "System health"):
        r = anon.get('/api/health/')
        expect(r, 200, "health check answers")
        check("Oracle package PKG_EVALUATION is VALID", r.data.get('pkg_evaluation_valid') is True)

    with section("ការរៀបចំមូលដ្ឋាន", "Reference data (Khmer)"):
        for value, km in zip(range(1, 6), ['មិនពេញចិត្ត', 'ត្រូវការកែលម្អ', 'ស្របតាមការរំពឹងទុក',
                                            'លើសពីការរំពឹងទុក', 'ល្អប្រសើរខ្លាំង']):
            RatingScaleLevel.objects.filter(scale=RatingScale.objects.first(), level_value=value).update(label_km=km)
        S['period'] = AcademicPeriod.objects.create(
            code='AY-2026-2027', name='ឆ្នាំសិក្សា ២០២៦-២០២៧ (Academic Year 2026-2027)',
            period_type='YEAR', start_date=date(2026, 9, 1), end_date=date(2027, 8, 31), is_current=True)
        for code, name, km, cat in [
            ('COMM', 'Communication', 'ទំនាក់ទំនង', 'Core'),
            ('TEAM', 'Teamwork', 'ការធ្វើការជាក្រុម', 'Core'),
            ('TECH', 'Technical Skill', 'ជំនាញបច្ចេកទេស', 'Technical'),
            ('PROB', 'Problem Solving', 'ការដោះស្រាយបញ្ហា', 'Core'),
            ('TEACH', 'Teaching Quality', 'គុណភាពនៃការបង្រៀន', 'Teaching'),
        ]:
            S[f'comp_{code}'] = Competency.objects.create(code=code, name=name, name_km=km, category=cat)
        admin = login('admin', ADMIN_PASSWORD)
        S['admin'] = admin
        expect(admin.get(f'{API}/competencies/'), 200, "competency list")
        r = expect(admin.get(f'{API}/rating-scales/'), 200, "rating scale list")
        check("rating levels have Khmer labels", all(lv['label_km'] for lv in r.data[0]['levels']))
        expect(admin.get(f'{API}/evaluation-types/'), 200, "evaluation type list")
        r = expect(admin.get(f'{API}/academic-periods/'), 200, "academic period list")
        check("Khmer academic period is listed", any('២០២៦' in p['name'] for p in r.data))

    with section("នាយកដ្ឋាន និងតួនាទី", "Departments and positions"):
        admin = S['admin']
        for key, code, name, km, utype, parent in UNITS:
            r = expect(admin.post(f'{API}/org-units/', {
                'code': code, 'name': name, 'name_km': km, 'unit_type': utype,
                'parent_id': S[f'unit_{parent}'] if parent else None}, format='json'), 201, f"create unit {km}")
            S[f'unit_{key}'] = r.data['id']
        r = admin.patch(f"{API}/org-units/{S['unit_it']}/", {'parent_id': S['unit_soft']}, format='json')
        expect(r, 400, "a faculty cannot be moved under its own department")
        expect(admin.patch(f"{API}/org-units/{S['unit_net']}/", {'name_km': 'ដេប៉ាតឺម៉ង់បណ្តាញ និងសុវត្ថិភាព'},
                           format='json'), 200, "rename a unit in Khmer")
        for key, code, title, km, level in POSITIONS:
            r = expect(admin.post(f'{API}/positions/', {'code': code, 'title': title, 'title_km': km,
                                                        'job_level': level}, format='json'), 201, f"create position {km}")
            S[f'pos_{key}'] = r.data['id']
        expect(admin.patch(f"{API}/positions/{S['pos_dev']}/", {'job_level': 2}, format='json'), 200, "update position")
        r = expect(admin.get(f'{API}/org-units/'), 200, "list units")
        check("5 units listed", len(r.data) == 5, len(r.data))

    with section("គ្រប់គ្រងអ្នកប្រើ", "User management"):
        admin = S['admin']
        r = expect(admin.get(f'{API}/admin/users/meta/'), 200, "user form choices")
        codes = {role['code'] for role in r.data['roles']}
        check("only three roles are offered: HR, MANAGER, STAFF",
              [role['code'] for role in r.data['roles']] == ['HR', 'MANAGER', 'STAFF'], f"roles offered: {sorted(codes)}")
        for key, username, first, last, fkm, lkm, gender, utype, roles, unit, pos, mgr in PEOPLE:
            r = admin.post(f'{API}/admin/users/', {
                'username': username, 'email': f'{username}@khmer-test.local', 'password': PASSWORD,
                'first_name': first, 'last_name': last, 'first_name_km': fkm, 'last_name_km': lkm,
                'user_type': utype, 'role_codes': roles,
                'employee_code': f'KH-{len(S):03d}',
                'org_unit_id': S.get(f'unit_{unit}'), 'position_id': S.get(f'pos_{pos}'),
                'manager_id': S.get(f'user_{mgr}'),
            }, format='json')
            expect(r, 201, f"create {lkm} {fkm} ({username})")
            S[f'user_{key}'] = r.data['id']
            check(f"  roles saved for {username}", sorted(r.data['roles']) == sorted(roles), r.data['roles'])
        User.objects.filter(pk=S['user_sreyneang']).update(gender='FEMALE')
        r = expect(admin.get(f'{API}/admin/users/', {'search': 'សុខ'}), 200, "search users by Khmer name")
        check("Khmer search finds សុខ ដារា", any(u['username'] == 'sok.dara' for u in r.data),
              [u['username'] for u in r.data])
        r = expect(admin.get(f'{API}/admin/users/', {'user_type': 'TEACHER'}), 200, "filter teachers")
        check("filter returns only the teacher", [u['username'] for u in r.data] == ['teacher.kosal'],
              [u['username'] for u in r.data])
        expect(admin.patch(f"{API}/admin/users/{S['user_dara']}/", {'phone': '012 345 678'}, format='json'),
               200, "update a user's phone")
        r = expect(admin.post(f'{API}/admin/users/', {'username': 'sok.dara', 'email': 'x@khmer-test.local',
                                                      'password': PASSWORD}, format='json'), 400, "duplicate username refused")

        # Login security on a temporary account, then delete it
        r = expect(admin.post(f'{API}/admin/users/', {
            'username': 'temp.chhay', 'email': 'temp.chhay@khmer-test.local', 'password': PASSWORD,
            'first_name_km': 'ឆាយ', 'last_name_km': 'បណ្តោះអាសន្ន'}, format='json'), 201, "create temporary user")
        temp_id = r.data['id']
        cache.clear()  # the login rate limit (5 a minute) is per account
        for attempt in range(1, 6):
            r = anon.post(f'{API}/auth/login/', {'username': 'temp.chhay', 'password': 'wrong'}, format='json')
        check("5 wrong passwords lock the account", 'locked' in short(r).lower(), short(r))
        cache.clear()
        r = anon.post(f'{API}/auth/login/', {'username': 'temp.chhay', 'password': PASSWORD}, format='json')
        check("the right password is refused while locked", r.status_code == 400 and 'locked' in short(r).lower(), short(r))
        expect(admin.post(f'{API}/admin/users/{temp_id}/unlock/'), 200, "admin unlocks the account")
        cache.clear()
        expect(anon.post(f'{API}/auth/login/', {'username': 'temp.chhay', 'password': PASSWORD}, format='json'),
               200, "login works after unlock")
        r = expect(admin.delete(f'{API}/admin/users/{temp_id}/'), 200, "delete the temporary user")
        check("it is deleted, not archived", not User.objects.filter(pk=temp_id).exists())

    with section("ចុះឈ្មោះ និងគណនី", "Registration, login and profile"):
        r = expect(anon.post(f'{API}/auth/register/', {
            'username': 'student.vuthy', 'email': 'student.vuthy@khmer-test.local', 'password': PASSWORD,
            'first_name': 'Vuthy', 'last_name': 'Nhim', 'first_name_km': 'វុទ្ធី', 'last_name_km': 'ញឹម',
            'gender': 'MALE', 'user_type': 'STUDENT'}, format='json'), 201, "a student registers")
        S['user_vuthy'] = r.data['user']['id']
        check("the new student gets the STAFF role", r.data['user']['roles'] == ['STAFF'], r.data['user']['roles'])
        refresh = r.data['refresh']
        r = expect(anon.post(f'{API}/auth/refresh/', {'refresh': refresh}, format='json'), 200, "refresh token")
        check("refresh returns a new access token", 'access' in r.data)
        vuthy = login('student.vuthy')
        r = expect(vuthy.get(f'{API}/teachers/'), 200, "list teachers")
        check("teacher ស៊ិន កុសល is listed", any(t['username'] == 'teacher.kosal' for t in r.data))
        r = expect(vuthy.patch(f'{API}/users/me/', {'teacher_id': S['user_kosal'], 'phone': '097 111 222',
                                                     'language': 'km'}, format='json'), 200, "student picks a teacher")
        check("profile shows the Khmer full name", r.data.get('full_name_km') or r.data.get('first_name_km') == 'វុទ្ធី',
              r.data.get('full_name_km'))
        check("teacher saved", r.data['teacher_id'] == S['user_kosal'], r.data.get('teacher_id'))
        sreyneang = login('student.sreyneang')
        expect(sreyneang.patch(f'{API}/users/me/', {'teacher_id': S['user_kosal']}, format='json'), 200,
               "second student picks the teacher")
        expect(vuthy.post(f'{API}/auth/change-password/', {'old_password': 'bad', 'new_password': 'Khmer@2027'},
                          format='json'), 400, "wrong current password refused")
        expect(vuthy.post(f'{API}/auth/change-password/', {'old_password': PASSWORD, 'new_password': 'Khmer@2027'},
                          format='json'), 200, "change password")
        cache.clear()
        login('student.vuthy', 'Khmer@2027')
        check("login with the new password", True)
        vuthy.post(f'{API}/auth/change-password/', {'old_password': 'Khmer@2027', 'new_password': PASSWORD}, format='json')

        upload = SimpleUploadedFile('avatar.png', PNG_1PX, content_type='image/png')
        expect(vuthy.post(f"{API}/users/{S['user_vuthy']}/avatar/", {'avatar': upload}, format='multipart'),
               200, "upload a profile photo")
        r = anon.get(f"{API}/users/{S['user_vuthy']}/avatar/")
        check("photo is served back", r.status_code == 200 and r.content == PNG_1PX, r.status_code)
        r2 = anon.get(f"{API}/users/{S['user_vuthy']}/avatar/", HTTP_IF_NONE_MATCH=r.headers.get('ETag'))
        check("unchanged photo answers 304", r2.status_code == 304, r2.status_code)
        bad = SimpleUploadedFile('a.gif', b'GIF89a', content_type='image/gif')
        expect(vuthy.post(f"{API}/users/{S['user_vuthy']}/avatar/", {'avatar': bad}, format='multipart'),
               400, "GIF photo refused")
        expect(vuthy.post(f"{API}/users/{S['user_dara']}/avatar/",
                          {'avatar': SimpleUploadedFile('a.png', PNG_1PX, content_type='image/png')},
                          format='multipart'), 403, "cannot change someone else's photo")

    with section("ការកំណត់ប្រព័ន្ធ", "System settings and audit log"):
        admin = S['admin']
        r = expect(admin.get(f'{API}/admin/settings/'), 200, "read settings")
        expect(admin.patch(f'{API}/admin/settings/', {'setting_key': 'security.lock_minutes', 'setting_value': '20'},
                           format='json'), 200, "change lock minutes")
        expect(admin.patch(f'{API}/admin/settings/', {'setting_key': 'security.lock_minutes', 'setting_value': 'abc'},
                           format='json'), 400, "a word is refused for a number setting")
        admin.patch(f'{API}/admin/settings/', {'setting_key': 'security.lock_minutes', 'setting_value': '15'}, format='json')
        expect(login('sok.dara').patch(f'{API}/admin/settings/', {'setting_key': 'security.lock_minutes',
                                                                   'setting_value': '1'}, format='json'),
               403, "an employee cannot change settings")
        sysadm = login('admin.sothea')
        expect(sysadm.patch(f'{API}/admin/settings/', {'setting_key': 'security.lock_minutes', 'setting_value': '15'},
                            format='json'), 200, "HR (shown the System page) can save settings")
        expect(sysadm.get(f'{API}/admin/audit-logs/'), 200, "HR can read the audit log")
        expect(login('mgr.vannak').get(f'{API}/admin/audit-logs/'), 403, "a manager cannot read the audit log")
        r = expect(admin.get(f'{API}/admin/audit-logs/'), 200, "admin reads the audit log")
        check("user creation was logged", any(log.get('action') == 'CREATE_USER' for log in r.data))

    with section("ទម្រង់វាយតម្លៃ", "Form builder"):
        hr = login('hr.sopheap')
        S['hr'] = hr
        scale_id = RatingScale.objects.first().id
        etype = EvaluationType.objects.get(code='PERFORMANCE').id

        def rating(text, km, comp, **extra):
            return {'question_text': text, 'question_text_km': km, 'question_type': 'RATING', 'scale_id': scale_id,
                    'competency_id': S[f'comp_{comp}'].id, 'weight': 1, 'is_required': True, 'is_scored': True, **extra}

        r = expect(hr.post(f'{API}/forms/', {
            'code': 'KH-ANNUAL-2026', 'name': 'ការវាយតម្លៃការងារប្រចាំឆ្នាំ ២០២៦ (Annual Review 2026)',
            'description': 'ទម្រង់វាយតម្លៃបុគ្គលិកប្រចាំឆ្នាំ', 'evaluation_type_id': etype,
            'default_scale_id': scale_id, 'status': 'DRAFT',
            'sections': [
                {'title': 'Core competencies', 'title_km': 'សមត្ថភាពស្នូល', 'weight': 60, 'questions': [
                    rating('Communicates clearly', 'និយាយ និងសរសេរបានច្បាស់លាស់', 'COMM'),
                    rating('Works well with the team', 'សហការល្អជាមួយក្រុម', 'TEAM'),
                    rating('Technical skill', 'ជំនាញបច្ចេកទេសក្នុងការងារ', 'TECH', requires_comment_below=2),
                ]},
                {'title': 'Results', 'title_km': 'លទ្ធផលការងារ', 'weight': 40, 'questions': [
                    rating('Solves problems', 'ដោះស្រាយបញ្ហាបានល្អ', 'PROB'),
                    {'question_text': 'Delivers on time?', 'question_text_km': 'បំពេញការងារទាន់ពេលវេលាឬទេ?',
                     'question_type': 'SINGLE_CHOICE', 'is_required': True, 'is_scored': False, 'options': [
                         {'label': 'Always', 'label_km': 'ជានិច្ច'}, {'label': 'Usually', 'label_km': 'ភាគច្រើន'},
                         {'label': 'Rarely', 'label_km': 'កម្រ'}]},
                    {'question_text': 'Main strengths', 'question_text_km': 'ចំណុចខ្លាំងសំខាន់ៗ',
                     'question_type': 'MULTI_CHOICE', 'is_required': True, 'is_scored': False, 'options': [
                         {'label': 'Honest', 'label_km': 'ស្មោះត្រង់'}, {'label': 'Creative', 'label_km': 'ច្នៃប្រឌិត'},
                         {'label': 'Patient', 'label_km': 'អត់ធ្មត់'}, {'label': 'Leader', 'label_km': 'ភាពជាអ្នកដឹកនាំ'}]},
                    {'question_text': 'Would you work with them again?', 'question_text_km': 'ចង់ធ្វើការជាមួយម្តងទៀតឬទេ?',
                     'question_type': 'YES_NO', 'is_required': True, 'is_scored': False},
                    {'question_text': 'Projects finished', 'question_text_km': 'ចំនួនគម្រោងដែលបានបញ្ចប់',
                     'question_type': 'NUMBER', 'is_required': False, 'is_scored': False},
                    {'question_text': 'Last project date', 'question_text_km': 'កាលបរិច្ឆេទគម្រោងចុងក្រោយ',
                     'question_type': 'DATE', 'is_required': False, 'is_scored': False},
                ]},
            ]}, format='json'), 201, "HR creates the annual review form in Khmer")
        form = r.data
        S['form'] = form['id']
        check("2 sections and 9 questions saved", len(form['sections']) == 2 and
              sum(len(s['questions']) for s in form['sections']) == 9)
        r = expect(hr.post(f"{API}/forms/{form['id']}/sections/", {'title': 'Comments', 'title_km': 'មតិយោបល់',
                                                                   'weight': 0, 'sort_order': 3}, format='json'),
                   201, "add a section")
        sec3 = r.data['id']
        expect(hr.post(f'{API}/sections/{sec3}/questions/', {
            'question_text': 'Other comments', 'question_text_km': 'មតិយោបល់ផ្សេងៗ', 'question_type': 'LONG_TEXT',
            'is_required': False, 'is_scored': False}, format='json'), 201, "add a long-text question")
        r = expect(hr.post(f'{API}/sections/{sec3}/questions/', {
            'question_text': 'To delete', 'question_text_km': 'សំណួរសាកល្បង', 'question_type': 'TEXT',
            'is_required': False, 'is_scored': False}, format='json'), 201, "add a question")
        expect(hr.delete(f"{API}/questions/{r.data['id']}/"), 200, "delete that question")
        expect(hr.post(f'{API}/sections/{sec3}/questions/', {'question_text': 'x', 'question_type': 'SLIDER'},
                       format='json'), 400, "unknown question type refused")
        expect(login('sok.dara').put(f"{API}/forms/{form['id']}/", {'name': 'hacked'}, format='json'), 403,
               "an employee cannot edit HR's form")
        r = expect(hr.put(f"{API}/forms/{form['id']}/", {'status': 'PUBLISHED'}, format='json'), 200, "publish the form")
        check("published_at is set", bool(r.data['published_at']))
        r = expect(hr.get(f'{API}/forms/'), 200, "HR lists own forms")
        check("the form is listed with 10 questions", any(f['id'] == form['id'] and f['questions_count'] == 10 for f in r.data))
        S['questions'] = {q['question_text']: q for s in hr.get(f"{API}/forms/{form['id']}/").data['sections']
                          for q in s['questions']}

    with section("វដ្តវាយតម្លៃ", "Review cycle and assignments"):
        hr = S['hr']
        draft = {'code': 'KH-REVIEW-2026', 'name': 'វដ្តវាយតម្លៃប្រចាំឆ្នាំ ២០២៦ (Annual Review Cycle 2026)',
                 'description': 'វាយតម្លៃ៣៦០ដឺក្រេ សម្រាប់ដេប៉ាតឺម៉ង់វិស្វកម្មកម្មវិធី',
                 'evaluation_type_id': EvaluationType.objects.get(code='PERFORMANCE').id, 'period_id': S['period'].id,
                 'start_date': str(TODAY - timedelta(days=21)), 'end_date': str(TODAY + timedelta(days=100)),
                 'self_review_deadline': str(TODAY + timedelta(days=24)),
                 'evaluator_deadline': str(TODAY + timedelta(days=40)),
                 'calibration_deadline': str(TODAY + timedelta(days=55)),
                 'result_release_date': str(TODAY + timedelta(days=60)), 'is_anonymous': False}
        expect(login('sok.dara').post(f'{API}/cycles/', draft, format='json'), 403, "an employee cannot create a cycle")
        r = expect(hr.post(f'{API}/cycles/', {**draft, 'end_date': str(TODAY - timedelta(days=30))}, format='json'),
                   400, "end date before start date refused")
        r = expect(hr.post(f'{API}/cycles/', draft, format='json'), 201, "HR creates the cycle")
        cycle = r.data['id']
        S['cycle'] = cycle
        expect(hr.post(f'{API}/cycles/{cycle}/generate-assignments/'), 400, "cannot assign before forms are chosen")
        r = expect(hr.put(f'{API}/cycles/{cycle}/', {
            'cycle_forms': [{'relationship_type': rel, 'form_id': S['form'], 'weight_in_final': w}
                            for rel, w in WEIGHTS.items()],
            'org_unit_ids': [S['unit_soft']]}, format='json'), 200, "choose forms, weights and the department")
        check("4 evaluator groups and 1 department saved", len(r.data['cycle_forms']) == 4 and len(r.data['scopes']) == 1)
        r = expect(hr.post(f'{API}/cycles/{cycle}/generate-assignments/'), 200, "generate assignments (PL/SQL)")
        made = EvaluationAssignment.objects.filter(cycle_id=cycle)
        by_rel = {rel: made.filter(relationship_type=rel).count() for rel in WEIGHTS}
        check("25 assignments: 5 self, 4 manager, 12 peer, 4 subordinate",
              by_rel == {'SELF': 5, 'MANAGER': 4, 'PEER': 12, 'SUBORDINATE': 4}, by_rel)
        outside = made.filter(evaluatee_id__in=[S['user_sokha'], S['user_vichea'], S['user_kosal']]).count()
        check("people outside the department get nothing", outside == 0, outside)
        check("cycle is OPEN", EvaluationCycle.objects.get(pk=cycle).status == 'OPEN')
        check("evaluators were notified", Notification.objects.filter(
            template_code='ASSIGNMENT_CREATED', user_id=S['user_dara']).exists())
        r = expect(hr.post(f'{API}/cycles/{cycle}/generate-assignments/'), 200, "generating again adds nothing")
        check("  no duplicates", r.data['assignments_generated'] == 0, r.data.get('assignments_generated'))
        expect(hr.put(f'{API}/cycles/{cycle}/', {'org_unit_ids': [S['unit_net']]}, format='json'), 400,
               "departments cannot change after assignments")
        r = expect(hr.post(f'{API}/cycles/{cycle}/remind/'), 200, "send reminders")
        check("  all 5 evaluators reminded", r.data.get('reminded') == 5, r.data.get('reminded'))
        expect(hr.post(f'{API}/cycles/{cycle}/remind/'), 400, "no second reminder within 12 hours")
        expect(hr.post(f'{API}/cycles/{cycle}/calculate-results/'), 400, "cannot calculate before any submission")

        # A cycle in use must not be deletable: Oracle would cascade away its evaluations
        r = hr.post(f'{API}/cycles/', {**draft, 'code': 'KH-DELETE-TEST', 'name': 'វដ្តសាកល្បងលុប',
                                       'cycle_forms': [{'relationship_type': 'SELF', 'form_id': S['form']}],
                                       'org_unit_ids': [S['unit_net']]}, format='json')
        tmp_cycle = r.data['id']
        hr.post(f'{API}/cycles/{tmp_cycle}/generate-assignments/')
        r = hr.delete(f'{API}/cycles/{tmp_cycle}/')
        kept = EvaluationAssignment.objects.filter(cycle_id=tmp_cycle).count()
        check("deleting a cycle that has evaluations is refused", r.status_code == 400 and kept > 0,
              f"{r.status_code}, assignments left: {kept}")
        # clean up the throwaway cycle and its notifications directly
        Notification.objects.filter(entity_type='ASSIGNMENT', entity_id__in=EvaluationAssignment.objects.filter(
            cycle_id=tmp_cycle).values('id')).delete()
        EvaluationCycle.objects.filter(pk=tmp_cycle).delete()
        check("  with a message that says to close it instead", 'Close it' in short(r), short(r))
        r = hr.post(f'{API}/cycles/', {**draft, 'code': 'KH-EMPTY', 'name': 'វដ្តទទេ'}, format='json')
        expect(hr.delete(f"{API}/cycles/{r.data['id']}/"), 200, "an unused draft cycle can be deleted")
        r = hr.delete(f"{API}/forms/{S['form']}/")
        check("deleting a form that is in use is refused with a clear message", r.status_code == 400 and
              'cannot be deleted' in short(r), f"{r.status_code}: {short(r)}")

    with section("បំពេញការវាយតម្លៃ", "Filling in evaluations"):
        clients = {k: login(dict((p[0], p[1]) for p in PEOPLE)[k]) for k in REVIEW_TEAM}
        S['clients'] = clients
        q = S['questions']
        name_of = {S[f'user_{k}']: k for k in REVIEW_TEAM}

        def answers(rating_value, rel):
            opts_single = q['Delivers on time?']['options']
            opts_multi = q['Main strengths']['options']
            return [
                *[{'question_id': q[t]['id'], 'rating_value': rating_value,
                   'comment_text': 'ល្អណាស់' if rating_value >= 4 else 'គួរកែលម្អបន្ថែម'}
                  for t in ('Communicates clearly', 'Works well with the team', 'Technical skill', 'Solves problems')],
                {'question_id': q['Delivers on time?']['id'], 'option_id': opts_single[0 if rating_value >= 4 else 1]['id']},
                {'question_id': q['Main strengths']['id'],
                 'option_ids': [o['id'] for o in opts_multi[:3 if rating_value >= 4 else 1]]},
                {'question_id': q['Would you work with them again?']['id'], 'bool_value': rating_value >= 3},
                {'question_id': q['Projects finished']['id'], 'number_value': rating_value * 2},
                {'question_id': q['Last project date']['id'], 'date_value': str(TODAY - timedelta(days=10))},
                {'question_id': q['Other comments']['id'], 'text_value': f'មតិយោបល់សម្រាប់ការវាយតម្លៃ {rel}'},
            ]

        dara = clients['dara']
        r = expect(dara.get(f'{API}/evaluations/my/'), 200, "ដារា sees his evaluations")
        mine = r.data
        check("ដារា has 1 self + 3 peer + 1 subordinate to do", len(mine) == 5, len(mine))
        self_eval = next(a for a in mine if a['relationship_type'] == 'SELF')
        ev = self_eval['evaluation_id']
        r = expect(dara.get(f'{API}/evaluations/{ev}/'), 200, "open the self-evaluation")
        check("questions come with Khmer text", r.data['form']['sections'][0]['questions'][0]['question_text_km'])
        r = expect(dara.put(f'{API}/evaluations/{ev}/answers/', {
            'overall_comment': 'សេចក្តីព្រាង', 'answers': answers(4, 'SELF')[:2]}, format='json'), 200, "save a draft")
        r = dara.post(f'{API}/evaluations/{ev}/submit/', {'answers': answers(4, 'SELF')[:2]}, format='json')
        check("submitting with required answers missing is refused", r.status_code == 400 and
              'required' in short(r), f"{r.status_code}: {short(r)}")
        check("  the draft answers are kept", EvaluationAnswer.objects.filter(evaluation_id=ev).count() >= 2)
        bad = answers(4, 'SELF')
        bad[0] = {**bad[0], 'rating_value': 6}
        expect(dara.put(f'{API}/evaluations/{ev}/answers/', {'answers': bad}, format='json'), 400, "rating 6 of 5 refused")
        bad = answers(4, 'SELF')
        bad[4] = {'question_id': q['Delivers on time?']['id'],
                  'option_ids': [o['id'] for o in q['Delivers on time?']['options'][:2]]}
        expect(dara.put(f'{API}/evaluations/{ev}/answers/', {'answers': bad}, format='json'), 400,
               "two options on a single-choice question refused")
        bad = answers(4, 'SELF')
        bad[4] = {'question_id': q['Delivers on time?']['id'], 'option_id': q['Main strengths']['options'][0]['id']}
        expect(dara.put(f'{API}/evaluations/{ev}/answers/', {'answers': bad}, format='json'), 400,
               "an option of another question refused")
        expect(clients['bopha'].put(f'{API}/evaluations/{ev}/answers/', {'answers': []}, format='json'), 403,
               "បុប្ផា cannot answer ដារា's self-evaluation")

        submitted = 0
        for key in REVIEW_TEAM:
            for a in clients[key].get(f'{API}/evaluations/my/').data:
                who = name_of[a['evaluatee_id']]
                rel = a['relationship_type']
                if (key, who, rel) == UNANSWERED:
                    continue
                rating_value = RATINGS[(key, who, rel)]
                r = clients[key].post(f"{API}/evaluations/{a['evaluation_id']}/submit/", {
                    'overall_comment': f'ការវាយតម្លៃរបស់ {key} សម្រាប់ {who}', 'strengths': 'ការងារមានគុណភាព',
                    'improvements': 'បន្តអភិវឌ្ឍជំនាញ', 'answers': answers(rating_value, rel)}, format='json')
                if check(f"{key} → {who} ({rel}) submitted, score {rating_value}",
                         r.status_code == 200 and float(r.data['overall_score']) == rating_value,
                         f"{r.status_code}: {short(r) or r.data.get('overall_score')}"):
                    submitted += 1
        check("24 of 25 evaluations submitted", submitted == 24, submitted)
        multi = EvaluationAnswer.objects.filter(question_id=q['Main strengths']['id'],
                                                evaluation__assignment__cycle_id=S['cycle'])
        check("multiple choice saved one row per ticked option", multi.count() > 24, multi.count())
        expect(dara.post(f'{API}/evaluations/{ev}/submit/', {'answers': answers(4, 'SELF')}, format='json'), 400,
               "a submitted evaluation cannot be submitted again")

        # The manager reads the team's work, without seeing who wrote peer reviews
        vannak = clients['vannak']
        r = expect(vannak.get(f'{API}/evaluations/team/'), 200, "manager lists the team's evaluations")
        peers = [a for a in r.data if a['relationship_type'] == 'PEER']
        check("peer reviewers are anonymous to the manager",
              peers and all(a['evaluator_name'] == 'Anonymous' and a['evaluation_id'] is None for a in peers))
        peer_eval = Evaluation.objects.filter(assignment__cycle_id=S['cycle'], assignment__relationship_type='PEER',
                                              assignment__evaluatee_id=S['user_dara']).first()
        expect(vannak.get(f'{API}/evaluations/{peer_eval.id}/'), 403, "manager cannot open a peer review")
        expect(S['hr'].get(f'{API}/evaluations/{peer_eval.id}/'), 200, "HR can open a peer review")

        # Revision loop
        expect(vannak.post(f'{API}/evaluations/{ev}/request-revision/', {'reason': 'ok'}, format='json'), 400,
               "revision reason too short refused")
        expect(vannak.post(f'{API}/evaluations/{ev}/request-revision/', {
            'reason': 'សូមបន្ថែមព័ត៌មានលម្អិតអំពីគម្រោង'}, format='json'), 200, "manager sends ដារា's self-review back")
        check("  ដារា is notified", Notification.objects.filter(user_id=S['user_dara'],
                                                                template_code='REVISION_REQUESTED').exists())
        r = expect(dara.get(f'{API}/evaluations/{ev}/'), 200, "ដារា reopens it")
        check("  the manager's note is shown", r.data.get('revision_note') and 'គម្រោង' in r.data['revision_note']['text'])
        r = expect(dara.post(f'{API}/evaluations/{ev}/submit/', {
            'overall_comment': 'បានបន្ថែមព័ត៌មានគម្រោងរួចហើយ', 'answers': answers(4, 'SELF')}, format='json'),
            200, "ដារា submits again")
        r = S["hr"].delete(f"{API}/questions/{q['Communicates clearly']['id']}/")
        check("a question that has answers cannot be deleted (clear message)", r.status_code == 400 and
              'cannot be deleted' in short(r), f"{r.status_code}: {short(r)}")
        r = expect(dara.get(f'{API}/evaluations/{ev}/'), 200, "load the answers back")
        got = sorted(a['option_id'] for a in r.data['answers'] if a['question_id'] == q['Main strengths']['id'])
        check("the 3 ticked strengths load back", got == sorted(o['id'] for o in q['Main strengths']['options'][:3]), got)

    with section("គណនាលទ្ធផល", "Scores, calibration, approval, publishing"):
        hr, cycle, clients = S['hr'], S['cycle'], S['clients']
        expect(hr.post(f'{API}/cycles/{cycle}/calculate-results/'), 200, "calculate results (PL/SQL)")
        res = {k: EvaluationResult.objects.get(cycle_id=cycle, evaluatee_id=S[f'user_{k}']) for k in REVIEW_TEAM}
        S['results'] = {k: r.id for k, r in res.items()}
        for k in REVIEW_TEAM:
            want = expected_score(k)
            got = float(res[k].calculated_score)
            check(f"{k}: score {got} (expected {want}), grade {res[k].final_grade}",
                  abs(got - want) < 0.002 and res[k].final_grade == grade(want), f"got {got} {res[k].final_grade}")
        check("pisey's 2 peer answers are left out (fewer than 3)",
              abs(float(res['pisey'].calculated_score) - 3.0) < 0.002, res['pisey'].calculated_score)
        check("results are ranked in the department", all(r.rank_in_unit for r in res.values()))
        check("competency scores were stored", res['dara'].competency_scores.count() > 0)
        r = hr.post(f'{API}/cycles/{cycle}/publish-results/')
        check("publishing before approval is refused and names who waits", r.status_code == 400 and
              'not approved' in short(r), short(r))
        r = expect(hr.get(f'{API}/calibration/results/', {'cycle_id': cycle}), 200, "calibration board")
        check("5 results on the board", len(r.data['results']) == 5, len(r.data['results']))
        r = expect(hr.post(f'{API}/calibration/adjust/', {'result_id': res['bopha'].id, 'new_score': '4.60',
                                                          'reason': 'ការរួមចំណែកលើគម្រោងធំរបស់មហាវិទ្យាល័យ'},
                           format='json'), 200, "HR calibrates បុប្ផា to 4.60")
        check("  grade becomes A", r.data['final_grade'] == 'A', r.data.get('final_grade'))
        expect(hr.post(f'{API}/calibration/adjust/', {'result_id': res['bopha'].id, 'new_score': '6',
                                                      'reason': 'too high'}, format='json'), 400, "score 6 refused")
        vannak = clients['vannak']
        expect(vannak.post(f"{API}/results/{res['vannak'].id}/approve/"), 403, "a manager cannot approve own result")
        expect(clients['dara'].post(f"{API}/results/{res['bopha'].id}/approve/"), 403, "an employee cannot approve")
        for k in ('dara', 'bopha', 'pisey', 'rithy'):
            expect(vannak.post(f"{API}/results/{res[k].id}/approve/", {'comment': 'យល់ព្រម'}, format='json'), 200,
                   f"manager approves {k}")
        expect(hr.post(f"{API}/results/{res['vannak'].id}/approve/", {'comment': 'HR យល់ព្រម'}, format='json'), 200,
               "HR approves the manager's result")
        r = expect(clients['dara'].get(f"{API}/results/{res['dara'].id}/"), 403, "ដារា cannot see his result before publishing")
        expect(hr.post(f'{API}/cycles/{cycle}/publish-results/'), 200, "publish the results")
        check("all 5 results published", EvaluationResult.objects.filter(cycle_id=cycle, status='PUBLISHED').count() == 5)
        check("employees notified", Notification.objects.filter(template_code='RESULT_PUBLISHED').count() == 5)
        check("the manager is asked to meet each employee",
              Notification.objects.filter(template_code='DISCUSSION_NEEDED', user_id=S['user_vannak']).count() == 4)

    with section("លទ្ធផល ការពិភាក្សា និងគោលដៅ", "Results, discussion, goals, appeals"):
        hr, clients, res, cycle = S['hr'], S['clients'], S['results'], S['cycle']
        dara, vannak = clients['dara'], clients['vannak']
        r = expect(dara.get(f'{API}/results/my/'), 200, "ដារា lists his results")
        check("one published result", len(r.data) == 1 and r.data[0]['status'] == 'PUBLISHED')
        r = expect(dara.get(f"{API}/results/{res['dara']}/"), 200, "ដារា opens his result")
        check("peer scores visible (3 answered)", r.data['peer_score'] is not None and not r.data.get('is_masked'))
        r = expect(clients['pisey'].get(f"{API}/results/{res['pisey']}/"), 200, "ពិសី opens her result")
        check("peer scores hidden for ពិសី (only 2 answered)", r.data.get('is_masked') and 'PEER' in r.data['hidden_groups'],
              r.data.get('hidden_groups'))
        expect(dara.get(f"{API}/results/{res['bopha']}/"), 403, "ដារា cannot see បុប្ផា's result")
        expect(dara.post(f"{API}/results/{res['dara']}/acknowledge/"), 400, "acknowledging waits for the manager's talk")
        meeting = {'meeting_at': (timezone.now() - timedelta(hours=2)).isoformat(),
                   'notes': 'បានពិភាក្សាអំពីលទ្ធផល និងផែនការឆ្នាំក្រោយ',
                   'goals': [{'title': 'រៀនបច្ចេកវិទ្យា Cloud', 'description': 'បញ្ចប់វគ្គសិក្សា AWS',
                              'due_date': str(TODAY + timedelta(days=180))},
                             {'title': 'ណែនាំបុគ្គលិកថ្មី', 'due_date': str(TODAY + timedelta(days=120))}]}
        expect(dara.put(f"{API}/results/{res['dara']}/discussion/", meeting, format='json'), 403,
               "an employee cannot record his own discussion")
        expect(vannak.put(f"{API}/results/{res['dara']}/discussion/", {
            **meeting, 'meeting_at': (timezone.now() + timedelta(days=2)).isoformat()}, format='json'), 400,
            "a meeting in the future is refused")
        r = expect(vannak.put(f"{API}/results/{res['dara']}/discussion/", meeting, format='json'), 200,
                   "manager records the talk and 2 goals")
        goal = r.data['goals'][0]['id']
        r = expect(dara.patch(f'{API}/goals/{goal}/', {'progress_pct': 40, 'note': 'បានចាប់ផ្តើមវគ្គសិក្សា'},
                              format='json'), 200, "ដារា updates goal progress")
        check("  goal is ON_TRACK at 40%", r.data['status'] == 'ON_TRACK' and float(r.data['progress_pct']) == 40)
        expect(clients['bopha'].patch(f'{API}/goals/{goal}/', {'progress_pct': 100}, format='json'), 403,
               "a colleague cannot update ដារា's goal")
        expect(dara.post(f"{API}/results/{res['dara']}/acknowledge/", {'comment': 'អរគុណសម្រាប់មតិយោបល់'},
                         format='json'), 200, "ដារា acknowledges")
        expect(dara.post(f"{API}/results/{res['dara']}/appeal/", {'reason': 'ខ្ញុំមិនយល់ស្របនឹងពិន្ទុនេះទេ'},
                         format='json'), 400, "no appeal after acknowledging")
        expect(clients['vannak'].post(f"{API}/results/{res['vannak']}/acknowledge/"), 200,
               "the manager (no manager above) acknowledges directly")

        bopha = clients['bopha']
        expect(bopha.post(f"{API}/results/{res['bopha']}/appeal/", {'reason': 'short'}, format='json'), 400,
               "appeal reason too short refused")
        expect(bopha.post(f"{API}/results/{res['bopha']}/appeal/", {
            'reason': 'ខ្ញុំគិតថាពិន្ទុការងារក្រុមគួរតែខ្ពស់ជាងនេះ'}, format='json'), 200, "បុប្ផា appeals")
        check("  HR is notified", Notification.objects.filter(template_code='APPEAL_FILED', user_id=S['user_hr']).exists())
        expect(bopha.post(f"{API}/results/{res['bopha']}/appeal/", {'reason': 'ម្តងទៀត សូមពិនិត្យឡើងវិញ'},
                          format='json'), 400, "only one appeal per result")
        expect(hr.post(f"{API}/results/{res['bopha']}/appeal/reject/", {
            'reason': 'ពិន្ទុត្រូវបានកែតម្រូវរួចហើយក្នុងការក្រិតតាមខ្នាត'}, format='json'), 200, "HR rejects the appeal")
        check("  បុប្ផា's score unchanged at 4.60", float(EvaluationResult.objects.get(pk=res['bopha']).final_score) == 4.6)

        pisey = clients['pisey']
        expect(pisey.post(f"{API}/results/{res['pisey']}/appeal/", {
            'reason': 'ការវាយតម្លៃមិនបានរាប់បញ្ចូលគម្រោងចុងក្រោយរបស់ខ្ញុំ'}, format='json'), 200, "ពិសី appeals")
        r = expect(hr.post(f'{API}/calibration/adjust/', {'result_id': res['pisey'], 'new_score': '3.60',
                                                          'reason': 'ទទួលយកការប្តឹងតវ៉ា'}, format='json'),
                   200, "HR accepts it with a new score of 3.60")
        check("  result is published again with grade B", r.data['status'] == 'PUBLISHED' and r.data['final_grade'] == 'B',
              f"{r.data.get('status')} {r.data.get('final_grade')}")
        check("  appeal marked UPHELD", Appeal.objects.filter(result_id=res['pisey'], status='UPHELD').exists())

        expect(clients['rithy'].post(f"{API}/results/{res['rithy']}/appeal/", {
            'reason': 'ខ្ញុំសូមស្នើឲ្យពិនិត្យពិន្ទុម្តងទៀត'}, format='json'), 200, "រិទ្ធី appeals")
        r = hr.post(f'{API}/cycles/{cycle}/close/')
        check("closing the cycle waits for open appeals", r.status_code == 400 and 'appeal' in short(r), short(r))
        expect(hr.post(f"{API}/results/{res['rithy']}/appeal/reject/", {
            'reason': 'ពិន្ទុត្រឹមត្រូវតាមការវាយតម្លៃទាំងអស់'}, format='json'), 200, "HR rejects រិទ្ធី's appeal")
        r = expect(hr.get(f'{API}/results/team/'), 200, "HR team results")
        check("HR sees all 5 results", len(r.data) == 5, len(r.data))
        r = expect(vannak.get(f'{API}/results/team/'), 200, "manager team results")
        check("manager sees his 4 employees and himself", len(r.data) == 5, len(r.data))
        expect(hr.post(f'{API}/cycles/{cycle}/close/'), 200, "close the cycle")
        expect(clients['bopha'].post(f"{API}/results/{res['bopha']}/acknowledge/"), 400,
               "បុប្ផា still has to have her talk first")

    with section("ការស្ទង់មតិសាធារណៈ", "Public survey link"):
        kosal = login('teacher.kosal')
        S['kosal'] = kosal
        r = expect(kosal.post(f'{API}/forms/', {
            'code': 'KH-TEACH-2026', 'name': 'ការវាយតម្លៃគុណភាពបង្រៀន (Teaching Quality Survey)',
            'evaluation_type_id': EvaluationType.objects.get(code='COURSE').id, 'status': 'PUBLISHED',
            'sections': [{'title': 'Teaching', 'title_km': 'ការបង្រៀន', 'weight': 100, 'questions': [
                {'question_text': 'Explains clearly', 'question_text_km': 'ពន្យល់មេរៀនបានច្បាស់',
                 'question_type': 'RATING', 'competency_id': S['comp_TEACH'].id, 'is_required': True},
                {'question_text': 'Is on time', 'question_text_km': 'ចូលបង្រៀនទាន់ម៉ោង',
                 'question_type': 'RATING', 'competency_id': S['comp_COMM'].id, 'is_required': True},
                {'question_text': 'What helps you learn?', 'question_text_km': 'អ្វីខ្លះជួយឲ្យអ្នករៀនបានល្អ?',
                 'question_type': 'MULTI_CHOICE', 'is_required': True, 'is_scored': False, 'options': [
                     {'label': 'Examples', 'label_km': 'ឧទាហរណ៍'}, {'label': 'Practice', 'label_km': 'ការអនុវត្ត'},
                     {'label': 'Slides', 'label_km': 'ស្លាយ'}, {'label': 'Homework', 'label_km': 'កិច្ចការផ្ទះ'}]},
                {'question_text': 'Comments', 'question_text_km': 'មតិយោបល់', 'question_type': 'TEXT',
                 'is_required': False, 'is_scored': False}]}]}, format='json'), 201, "teacher creates a survey")
        survey = r.data
        S['survey'] = survey['id']
        qs = {q['question_text']: q for q in survey['sections'][0]['questions']}
        r = expect(anon.get(f"{API}/public/forms/{survey['id']}/"), 200, "anyone can open the survey link")
        check("the link shows the Khmer questions", r.data['sections'][0]['questions'][0]['question_text_km'])

        def reply(r1, r2, picks, text):
            return [{'question_id': qs['Explains clearly']['id'], 'rating_value': r1},
                    {'question_id': qs['Is on time']['id'], 'rating_value': r2},
                    {'question_id': qs['What helps you learn?']['id'],
                     'option_ids': [qs['What helps you learn?']['options'][i]['id'] for i in picks]},
                    {'question_id': qs['Comments']['id'], 'text_value': text}]

        users_before = User.objects.count()
        r = expect(anon.post(f"{API}/public/forms/{survey['id']}/submit/", {
            'guest_name': 'ម៉ៅ សុជាតា', 'guest_email': 'sochiata@khmer-test.local',
            'answers': reply(5, 4, [0, 1], 'លោកគ្រូបង្រៀនល្អណាស់')}, format='json'), 201, "a guest answers")
        check("  guest score 4.5", r.data['overall_score'] == 4.5, r.data.get('overall_score'))
        expect(anon.post(f"{API}/public/forms/{survey['id']}/submit/", {
            'answers': reply(5, 4, [0], '')[:2]}, format='json'), 400, "missing required answer refused")
        r = expect(login('student.sreyneang').post(f"{API}/public/forms/{survey['id']}/submit/", {
            'answers': reply(4, 4, [1, 2, 3], 'ចង់បានលំហាត់អនុវត្តច្រើនជាងនេះ')}, format='json'),
            201, "a logged-in student answers")
        extra = User.objects.count() - users_before
        check("answering while logged in does not create a copy of the student's account", extra == 1,
              f"{extra} new accounts for 1 guest + 1 student")
        expect(login('student.sreyneang').post(f"{API}/public/forms/{survey['id']}/submit/", {
            'answers': reply(4, 4, [1], '')}, format='json'), 400, "the same student cannot answer twice")
        expect(kosal.post(f"{API}/public/forms/{survey['id']}/submit/", {
            'answers': reply(5, 5, [0], '')}, format='json'), 400, "the teacher cannot answer his own survey")
        r = expect(login('student.sreyneang').get(f'{API}/evaluations/my/'), 200, "student's evaluation list")
        check("  her survey answer is listed under her own account",
              any(a['form_id'] == survey['id'] and a['status'] == 'SUBMITTED' for a in r.data))
        r = kosal.post(f'{API}/forms/', {'code': 'KH-DRAFT', 'name': 'ទម្រង់ព្រាង', 'status': 'DRAFT'}, format='json')
        expect(anon.get(f"{API}/public/forms/{r.data['id']}/"), 403, "a draft survey link does not open")
        r = expect(kosal.get(f'{API}/results/my/'), 200, "teacher sees the survey result")
        survey_res = [x for x in r.data if x['cycle_code'] == f"CYC-FORM-{survey['id']}"]
        check("  result has 2 responses, average 4.25", survey_res and survey_res[0].get('response_count') == 2
              and abs(float(survey_res[0]['final_score']) - 4.25) < 0.01,
              survey_res[0] if survey_res else r.data)
        r = expect(kosal.get(f"{API}/reports/forms/{survey['id']}/"), 200, "teacher opens the survey report")
        mq = next(x for s in r.data['sections'] for x in s['questions'] if x['question_type'] == 'MULTI_CHOICE')
        counts = {c['label_km']: c['count'] for c in mq['choice_counts']}
        check("  multiple-choice counts: ការអនុវត្ត 2, ឧទាហរណ៍ 1, ស្លាយ 1, កិច្ចការផ្ទះ 1",
              counts == {'ឧទាហរណ៍': 1, 'ការអនុវត្ត': 2, 'ស្លាយ': 1, 'កិច្ចការផ្ទះ': 1}, counts)
        check("  2 respondents counted (not 5 rows)", mq['answers_count'] == 2, mq['answers_count'])
        expect(login('student.vuthy').get(f"{API}/reports/forms/{survey['id']}/"), 403,
               "a student cannot open the teacher's report")

    with section("របាយការណ៍", "Reports"):
        hr, cycle = S['hr'], S['cycle']
        r = expect(hr.get(f'{API}/reports/summary/', {'cycle_id': cycle}), 200, "HR summary report")
        check("progress from v_cycle_progress", len(r.data['progress']) > 0)
        check("grade distribution from v_grade_distribution", len(r.data['grade_distribution']) > 0)
        check("department competency averages", len(r.data['unit_competency_averages']) > 0)
        r = expect(login('sok.dara').get(f'{API}/reports/summary/'), 200, "employee summary")
        check("employees do not get HR's figures", r.data['progress'] == [] and r.data['cycles'] == [])
        expect(hr.get(f'{API}/reports/forms/'), 200, "form report list")
        r = expect(hr.get(f"{API}/reports/forms/{S['form']}/"), 200, "annual review form report")
        check("  24 submissions counted", r.data['summary']['total_submissions'] == 24, r.data['summary'])
        r = expect(login('sok.dara').get(f'{API}/reports/user-data/'), 200, "ដារា's own data report")
        check("  shows his Khmer name and department", r.data['user']['last_name_km'] == 'សុខ' and
              r.data['user']['department'] == 'Software Engineering Department', r.data['user'].get('department'))
        expect(login('sok.dara').get(f"{API}/reports/users/{S['user_bopha']}/"), 403, "ដារា cannot read បុប្ផា's report")
        expect(hr.get(f"{API}/reports/users/{S['user_dara']}/"), 200, "HR reads ដារា's report")
        expect(S['clients']['vannak'].post(f'{API}/reports/snapshot/', {
            'cycle_id': cycle, 'report_type': 'EXECUTIVE_SUMMARY',
            'snapshot_data': {'note': 'របាយការណ៍សង្ខេប'}}, format='json'), 201, "manager saves a report snapshot")
        expect(login('sok.dara').post(f'{API}/reports/snapshot/', {'cycle_id': cycle}, format='json'), 403,
               "an employee cannot save snapshots")

    with section("ការជូនដំណឹង", "Notifications"):
        dara = login('sok.dara')
        r = expect(dara.get(f'{API}/notifications/'), 200, "ដារា's notifications")
        check("he has unread notifications", r.data['unread_count'] > 0, r.data['unread_count'])
        first = r.data['notifications'][0]['id']
        expect(dara.post(f'{API}/notifications/{first}/read/'), 200, "mark one as read")
        other = Notification.objects.filter(user_id=S['user_bopha']).first()
        expect(dara.post(f'{API}/notifications/{other.id}/read/'), 404, "cannot touch បុប្ផា's notification")
        expect(dara.post(f'{API}/notifications/mark-all-read/'), 200, "mark all as read")
        check("nothing unread left", dara.get(f'{API}/notifications/').data['unread_count'] == 0)

    with section("សិទ្ធិ", "Permissions"):
        dara = login('sok.dara')
        expect(dara.get(f'{API}/admin/users/'), 403, "employee cannot list users")
        expect(dara.post(f'{API}/org-units/', {'code': 'X', 'name': 'X'}, format='json'), 403, "employee cannot add units")
        expect(dara.post(f"{API}/cycles/{S['cycle']}/publish-results/"), 403, "employee cannot publish results")
        expect(dara.get(f'{API}/calibration/results/'), 403, "employee cannot open the calibration board")
        expect(anon.get(f'{API}/evaluations/my/'), 401, "no login, no data")
        hr_user = User.objects.get(pk=S['user_hr'])
        try:
            hr_user.has_perm_code('cycles.manage')
            check("permission-code check runs", True)
        except Exception as exc:
            check("permission-code check runs", False, f"{type(exc).__name__}: {exc}"[:150])


def summary():
    passed = sum(1 for r in RESULTS if r[2])
    failed = [r for r in RESULTS if not r[2]]
    print("\n" + "═" * 78)
    print(f" លទ្ធផល · RESULT: {passed} passed, {len(failed)} failed, {len(RESULTS)} checks")
    for sec, label, _, detail in failed:
        print(f"   ❌ [{sec}] {label}  — {detail}")
    print("═" * 78)
    print(f" Data kept. Log in with any account above, password {PASSWORD} (admin: {ADMIN_PASSWORD}).")
    return not failed


if __name__ == '__main__':
    if '--reset' in sys.argv:
        from khmer_reset_data import reset
        reset()
    elif User.objects.filter(username='hr.sopheap').exists():
        raise SystemExit("Khmer test data already exists. Run with --reset to start again.")
    run()
    sys.exit(0 if summary() else 1)
