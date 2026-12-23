"""
Fill every table with Khmer sample data, on top of what khmer_system_check.py creates.

Adds: permissions for each role, notification templates (English and Khmer), semesters,
more teachers, students and staff, courses with sections and enrolments, a teacher
evaluation by students (scored and published), an open mid-year cycle that is half done
(drafts, a late evaluation, reminder rules, peer nominations), a probation cycle still in
draft, development plans and attachments.

    venv/bin/python khmer_seed_data.py           # adds to the existing Khmer data
    venv/bin/python khmer_seed_data.py --reset   # deletes everything except admin, then
                                                 # runs khmer_system_check.py and this seed

Every account's password is Khmer@2026 (admin: admin123).
"""
import hashlib
import sys
from datetime import date, timedelta

import khmer_system_check as base  # sets Django up
from khmer_system_check import API, PASSWORD, TODAY, check, expect, login, section

from django.db import connection, transaction  # noqa: E402
from django.utils import timezone  # noqa: E402

from apps.accounts.models import Role, User  # noqa: E402
from apps.cycles.models import AcademicPeriod, CycleForm, EvaluationCycle, EvaluationType  # noqa: E402
from apps.evaluations.models import Evaluation, EvaluationAssignment  # noqa: E402
from apps.forms.models import Competency, EvaluationForm, FormQuestion, RatingScale  # noqa: E402
from apps.notifications.models import Notification  # noqa: E402
from apps.organization.models import OrgUnit, Position  # noqa: E402
from apps.results.models import Appeal, EvaluationResult  # noqa: E402

S = {}


def sql(statement, params=(), returning=False):
    """Plain SQL for the tables whose Django models do not match the schema (or have none)."""
    with connection.cursor() as cur:
        if returning:
            # Django's cursor cannot bind an OUT variable, so this goes to the oracledb cursor
            raw = cur.cursor.cursor
            new_id = raw.var(int)
            raw.execute(statement.replace('%s', ':{}').format(*range(1, len(params) + 1))
                        + f" RETURNING id INTO :{len(params) + 1}", list(params) + [new_id])
            return new_id.getvalue()[0]
        cur.execute(statement, list(params))
        return cur.rowcount


def ids(model, **filters):
    return {o.code: o.id for o in model.objects.filter(**filters)}


# ---------------------------------------------------------------------------------------------
PERMISSIONS = [
    # code, module, description
    ('user.view', 'ACCOUNTS', 'មើលបញ្ជីអ្នកប្រើ · View users'),
    ('user.manage', 'ACCOUNTS', 'បង្កើត កែ និងលុបអ្នកប្រើ · Create, edit and delete users'),
    ('org.manage', 'ORGANIZATION', 'គ្រប់គ្រងនាយកដ្ឋាន និងតួនាទី · Manage departments and positions'),
    ('form.create', 'FORMS', 'បង្កើតទម្រង់ និងការស្ទង់មតិផ្ទាល់ខ្លួន · Create own forms and surveys'),
    ('form.manage_all', 'FORMS', 'កែទម្រង់របស់អ្នកដទៃ · Edit everyone\'s forms'),
    ('cycle.manage', 'CYCLES', 'បង្កើត និងបិទវដ្តវាយតម្លៃ · Create and close review cycles'),
    ('cycle.assign', 'CYCLES', 'ចាត់តាំងការវាយតម្លៃ និងផ្ញើការរំលឹក · Assign evaluations and send reminders'),
    ('evaluation.submit', 'EVALUATIONS', 'បំពេញ និងបញ្ជូនការវាយតម្លៃ · Fill in and submit evaluations'),
    ('evaluation.view_team', 'EVALUATIONS', 'មើលការវាយតម្លៃរបស់ក្រុម · See the team\'s evaluations'),
    ('evaluation.request_revision', 'EVALUATIONS', 'ស្នើឲ្យកែការវាយតម្លៃ · Send an evaluation back'),
    ('result.view_own', 'RESULTS', 'មើលលទ្ធផលផ្ទាល់ខ្លួន · See own results'),
    ('result.view_team', 'RESULTS', 'មើលលទ្ធផលរបស់ក្រុម · See the team\'s results'),
    ('result.approve', 'RESULTS', 'អនុម័តលទ្ធផល · Approve results'),
    ('result.calibrate', 'RESULTS', 'ក្រិតពិន្ទុតាមខ្នាត · Calibrate scores'),
    ('result.publish', 'RESULTS', 'ផ្សព្វផ្សាយលទ្ធផល · Publish results'),
    ('appeal.file', 'RESULTS', 'ប្តឹងតវ៉ាលទ្ធផល · Appeal a result'),
    ('appeal.decide', 'RESULTS', 'សម្រេចលើការប្តឹងតវ៉ា · Decide appeals'),
    ('report.view', 'REPORTS', 'មើលរបាយការណ៍ · View reports'),
    ('report.snapshot', 'REPORTS', 'រក្សាទុករបាយការណ៍ · Save report snapshots'),
    ('settings.manage', 'SYSTEM', 'កែការកំណត់ប្រព័ន្ធ · Change system settings'),
    ('audit.view', 'SYSTEM', 'មើលកំណត់ហេតុសកម្មភាព · Read the audit log'),
]
ALL = [p[0] for p in PERMISSIONS]
ROLE_PERMISSIONS = {
    'HR': ALL,
    'MANAGER': ['form.create', 'evaluation.submit', 'evaluation.view_team', 'evaluation.request_revision',
                'result.view_own', 'result.view_team', 'result.approve', 'appeal.file', 'report.view',
                'report.snapshot'],
    'STAFF': ['form.create', 'evaluation.submit', 'result.view_own', 'appeal.file'],
}

TEMPLATES = [
    # code, English subject, English body, Khmer subject, Khmer body
    ('ASSIGNMENT_CREATED', 'New evaluation assigned', 'You have a new evaluation to complete for {cycle}.',
     'មានការវាយតម្លៃថ្មី', 'អ្នកមានការវាយតម្លៃថ្មីត្រូវបំពេញសម្រាប់ {cycle}។'),
    ('DEADLINE_REMINDER', 'Evaluation deadline reminder', 'Please submit your evaluations for {cycle} by {due}.',
     'រំលឹកកាលកំណត់', 'សូមបញ្ជូនការវាយតម្លៃរបស់អ្នកសម្រាប់ {cycle} មុនថ្ងៃ {due}។'),
    ('RESULT_PUBLISHED', 'Your result is available', 'The results for {cycle} have been published.',
     'លទ្ធផលរបស់អ្នករួចរាល់', 'លទ្ធផលនៃ {cycle} ត្រូវបានផ្សព្វផ្សាយហើយ។'),
    ('REVISION_REQUESTED', 'Evaluation sent back', 'Your manager asked you to revise an evaluation: {reason}',
     'ការវាយតម្លៃត្រូវបានបញ្ជូនត្រឡប់', 'អ្នកគ្រប់គ្រងស្នើឲ្យអ្នកកែការវាយតម្លៃ៖ {reason}'),
    ('DISCUSSION_NEEDED', 'Meet with your employee', 'Discuss the result of {cycle} and agree on the next goals.',
     'សូមជួបពិភាក្សាជាមួយបុគ្គលិក', 'សូមពិភាក្សាលទ្ធផលនៃ {cycle} និងកំណត់គោលដៅបន្ទាប់។'),
    ('DISCUSSION_RECORDED', 'Your review discussion was recorded', 'Check your new goals, then acknowledge or appeal.',
     'ការពិភាក្សាត្រូវបានកត់ត្រា', 'សូមពិនិត្យគោលដៅថ្មី រួចទទួលស្គាល់ ឬប្តឹងតវ៉ាលទ្ធផល។'),
    ('APPEAL_FILED', 'An employee appealed a result', '{name} appealed the result of {cycle}.',
     'មានការប្តឹងតវ៉ាថ្មី', '{name} បានប្តឹងតវ៉ាលទ្ធផលនៃ {cycle}។'),
    ('APPEAL_REJECTED', 'Your appeal was not accepted', 'Your score stays {score}. Reason: {reason}',
     'ការប្តឹងតវ៉ាមិនត្រូវបានទទួលយក', 'ពិន្ទុរបស់អ្នកនៅតែ {score}។ មូលហេតុ៖ {reason}'),
    ('APPEAL_UPHELD', 'Your appeal was upheld', 'Your score was changed to {score}. Reason: {reason}',
     'ការប្តឹងតវ៉ាត្រូវបានទទួលយក', 'ពិន្ទុរបស់អ្នកត្រូវបានប្តូរទៅ {score}។ មូលហេតុ៖ {reason}'),
]

# key, username, first, last, first_km, last_km, gender, type, roles, unit, position, manager
NEW_PEOPLE = [
    ('chantha', 'teacher.chantha', 'Chantha', 'Sun', 'ចាន់ថា', 'ស៊ុន', 'FEMALE', 'TEACHER',
     ['STAFF'], 'KH-FIT', 'POS-LECT', None),
    ('socheat', 'net.socheat', 'Socheat', 'Lay', 'សុជាតិ', 'ឡាយ', 'MALE', 'STAFF',
     ['STAFF'], 'KH-NET', 'POS-DEV', 'mgr.sokha'),
    ('malis', 'net.malis', 'Malis', 'Seng', 'ម៉ាលិស', 'សេង', 'FEMALE', 'STAFF',
     ['STAFF'], 'KH-NET', 'POS-DEV', 'mgr.sokha'),
    ('mony', 'student.mony', 'Mony', 'Chhim', 'មុនី', 'ឈឹម', 'FEMALE', 'STUDENT', ['STAFF'], None, None, None),
    ('sopheak', 'student.sopheak', 'Sopheak', 'Suon', 'សុភ័ក្រ', 'សួន', 'MALE', 'STUDENT', ['STAFF'], None, None, None),
    ('kanha', 'student.kanha', 'Kanha', 'Chea', 'កញ្ញា', 'ជា', 'FEMALE', 'STUDENT', ['STAFF'], None, None, None),
    ('ratana', 'student.ratana', 'Ratana', 'Tep', 'រតនា', 'ទេព', 'FEMALE', 'STUDENT', ['STAFF'], None, None, None),
    ('visal', 'student.visal', 'Visal', 'Hieng', 'វិសាល', 'ហ៊ាង', 'MALE', 'STUDENT', ['STAFF'], None, None, None),
    ('davy', 'student.davy', 'Davy', 'Mom', 'ដាវី', 'ម៉ម', 'FEMALE', 'STUDENT', ['STAFF'], None, None, None),
]
STUDENTS = ['student.sreyneang', 'student.vuthy', 'student.mony', 'student.sopheak',
            'student.kanha', 'student.ratana', 'student.visal', 'student.davy']

COURSES = [
    # code, name, unit, credits, teacher, section, students (indexes into STUDENTS)
    ('KH-DB301', 'ប្រព័ន្ធមូលដ្ឋានទិន្នន័យ Oracle (Oracle Database Systems)', 'KH-SOFT', 3,
     'teacher.kosal', 'A', [0, 1, 2, 3, 4, 5]),
    ('KH-WEB201', 'ការអភិវឌ្ឍគេហទំព័រ (Web Development)', 'KH-SOFT', 3, 'teacher.kosal', 'B', [2, 3, 6, 7]),
    ('KH-NET202', 'បណ្តាញកុំព្យូទ័រ (Computer Networks)', 'KH-NET', 3, 'teacher.chantha', 'A', [0, 1, 4, 5, 6]),
    ('KH-OS201', 'ប្រព័ន្ធប្រតិបត្តិការ (Operating Systems)', 'KH-FIT', 2, 'teacher.chantha', 'A', [1, 3, 7]),
]
# How each student rates each teacher in each course (1-5); None = has not answered yet
COURSE_RATINGS = {
    'KH-DB301': [5, 4, 5, 4, 5, 4], 'KH-WEB201': [4, 4, 5, None],
    'KH-NET202': [3, 4, 4, 3, None], 'KH-OS201': [4, 3, 4],
}


def run_seed():
    hr = login('hr.sopheap')
    admin = login('admin', base.ADMIN_PASSWORD)
    S['hr'] = hr

    with section("សិទ្ធិតាមតួនាទី", "Permissions for each role"):
        with transaction.atomic():
            # The reset keeps this table, so start it fresh (role links go with it: ON DELETE CASCADE)
            sql("DELETE FROM permissions")
            perm_ids = {}
            for code, module, desc in PERMISSIONS:
                perm_ids[code] = sql("INSERT INTO permissions (code, module, description) VALUES (%s, %s, %s)",
                                     (code, module, desc), returning=True)
            roles = ids(Role)
            links = 0
            for role, codes in ROLE_PERMISSIONS.items():
                for code in codes:
                    sql("INSERT INTO role_permissions (role_id, permission_id) VALUES (%s, %s)",
                        (roles[role], perm_ids[code]))
                    links += 1
        check(f"{len(PERMISSIONS)} permissions, {links} role links", links == 35, links)
        check("a manager has result.approve", User.objects.get(username='mgr.vannak').has_perm_code('result.approve'))
        check("an employee does not", not User.objects.get(username='sok.dara').has_perm_code('result.approve'))

    with section("គំរូការជូនដំណឹង", "Notification templates (English + Khmer)"):
        made = 0
        for code, subj, body, subj_km, body_km in TEMPLATES:
            for lang, s, b in (('en', subj, body), ('km', subj_km, body_km)):
                with connection.cursor() as cur:
                    cur.execute("SELECT COUNT(*) FROM notification_templates WHERE code=%s AND channel='IN_APP' "
                                "AND language=%s", [code, lang])
                    if cur.fetchone()[0]:
                        continue
                sql("INSERT INTO notification_templates (code, channel, subject, body, language) "
                    "VALUES (%s, 'IN_APP', %s, %s, %s)", (code, s, b, lang))
                made += 1
        with connection.cursor() as cur:
            cur.execute("SELECT COUNT(DISTINCT code || language) FROM notification_templates WHERE channel='IN_APP'")
            total = cur.fetchone()[0]
        check(f"{made} templates added; all {len(TEMPLATES)} codes have English and Khmer",
              total >= 2 * len(TEMPLATES), total)

    with section("ឆមាសសិក្សា", "Academic periods"):
        S['sem1'] = AcademicPeriod.objects.create(
            code='S1-2026-2027', name='ឆមាសទី១ ឆ្នាំសិក្សា ២០២៦-២០២៧ (Semester 1)', period_type='SEMESTER',
            start_date=date(2026, 9, 1), end_date=date(2027, 1, 31), is_current=True)
        S['sem2'] = AcademicPeriod.objects.create(
            code='S2-2026-2027', name='ឆមាសទី២ ឆ្នាំសិក្សា ២០២៦-២០២៧ (Semester 2)', period_type='SEMESTER',
            start_date=date(2027, 2, 1), end_date=date(2027, 7, 31))
        AcademicPeriod.objects.create(
            code='AY-2025-2026', name='ឆ្នាំសិក្សា ២០២៥-២០២៦ (Academic Year 2025-2026)', period_type='YEAR',
            start_date=date(2025, 9, 1), end_date=date(2026, 8, 31))
        r = expect(hr.get(f'{API}/academic-periods/'), 200, "list periods")
        check("4 periods listed", len(r.data) == 4, len(r.data))

    with section("អ្នកប្រើបន្ថែម", "More teachers, students and staff"):
        units, positions = ids(OrgUnit), ids(Position)
        for key, username, first, last, fkm, lkm, gender, utype, roles, unit, pos, mgr in NEW_PEOPLE:
            r = admin.post(f'{API}/admin/users/', {
                'username': username, 'email': f'{username}@khmer-test.local', 'password': PASSWORD,
                'first_name': first, 'last_name': last, 'first_name_km': fkm, 'last_name_km': lkm,
                'user_type': utype, 'role_codes': roles, 'employee_code': f'KH-{username.upper()[:16]}',
                'org_unit_id': units.get(unit), 'position_id': positions.get(pos),
                'manager_id': User.objects.get(username=mgr).id if mgr else None,
            }, format='json')
            expect(r, 201, f"create {lkm} {fkm} ({username})")
            User.objects.filter(pk=r.data['id']).update(gender=gender)
        # Each student picks a teacher on the profile page
        for i, username in enumerate(STUDENTS):
            teacher = 'teacher.kosal' if i % 2 == 0 else 'teacher.chantha'
            expect(login(username).patch(f'{API}/users/me/', {
                'teacher_id': User.objects.get(username=teacher).id, 'language': 'km'}, format='json'),
                200, f"{username} chooses {teacher}")
        r = expect(login('teacher.kosal').get(f'{API}/teachers/'), 200, "teacher list")
        check("2 teachers", len(r.data) == 2, [t['username'] for t in r.data])

    with section("មុខវិជ្ជា និងការចុះឈ្មោះ", "Courses, sections and enrolments"):
        units = ids(OrgUnit)
        S['offerings'] = {}
        with transaction.atomic():
            for code, name, unit, credits, teacher, sec, students in COURSES:
                course_id = sql("INSERT INTO courses (code, name, org_unit_id, credits) VALUES (%s, %s, %s, %s)",
                                (code, name, units[unit], credits), returning=True)
                offering = sql("INSERT INTO course_offerings (course_id, teacher_id, period_id, section_name) "
                               "VALUES (%s, %s, %s, %s)",
                               (course_id, User.objects.get(username=teacher).id, S['sem1'].id, f'ក្រុម {sec}'),
                               returning=True)
                S['offerings'][code] = (offering, teacher, [STUDENTS[i] for i in students])
                for i in students:
                    sql("INSERT INTO course_enrollments (offering_id, student_id) VALUES (%s, %s)",
                        (offering, User.objects.get(username=STUDENTS[i]).id))
        with connection.cursor() as cur:
            cur.execute("SELECT COUNT(*) FROM course_enrollments")
            check("4 courses, 4 sections, 18 enrolments", cur.fetchone()[0] == 18)

    with section("ទម្រង់ថ្មី", "Teacher evaluation and probation forms"):
        scale = RatingScale.objects.first().id
        comp = ids(Competency)

        def rating(text, km, code):
            return {'question_text': text, 'question_text_km': km, 'question_type': 'RATING', 'scale_id': scale,
                    'competency_id': comp[code], 'is_required': True, 'is_scored': True}

        r = expect(hr.post(f'{API}/forms/', {
            'code': 'KH-COURSE-EVAL', 'name': 'ការវាយតម្លៃគ្រូបង្រៀនដោយនិស្សិត (Student Evaluation of Teaching)',
            'description': 'និស្សិតវាយតម្លៃគ្រូបង្រៀនសម្រាប់មុខវិជ្ជានីមួយៗ',
            'evaluation_type_id': EvaluationType.objects.get(code='COURSE').id, 'default_scale_id': scale,
            'status': 'PUBLISHED', 'sections': [
                {'title': 'Teaching', 'title_km': 'ការបង្រៀន', 'weight': 70, 'questions': [
                    rating('Explains the lesson clearly', 'ពន្យល់មេរៀនបានច្បាស់លាស់', 'TEACH'),
                    rating('Gives useful examples', 'ផ្តល់ឧទាហរណ៍ដែលមានប្រយោជន៍', 'TEACH'),
                    rating('Knows the subject well', 'មានចំណេះដឹងស៊ីជម្រៅលើមុខវិជ្ជា', 'TECH'),
                ]},
                {'title': 'Classroom', 'title_km': 'ថ្នាក់រៀន', 'weight': 30, 'questions': [
                    rating('Listens to students', 'ស្តាប់មតិរបស់និស្សិត', 'COMM'),
                    {'question_text': 'How often did you attend?', 'question_text_km': 'តើអ្នកចូលរៀនញឹកញាប់ប៉ុណ្ណា?',
                     'question_type': 'SINGLE_CHOICE', 'is_required': True, 'is_scored': False, 'options': [
                         {'label': 'Every class', 'label_km': 'គ្រប់ម៉ោង'},
                         {'label': 'Most classes', 'label_km': 'ភាគច្រើន'},
                         {'label': 'Sometimes', 'label_km': 'ម្តងម្កាល'}]},
                    {'question_text': 'What should the teacher keep doing?',
                     'question_text_km': 'តើគ្រូគួរបន្តធ្វើអ្វីខ្លះ?', 'question_type': 'TEXT',
                     'is_required': False, 'is_scored': False},
                ]}]}, format='json'), 201, "HR creates the teacher evaluation form")
        S['course_form'] = r.data['id']
        S['course_q'] = {q['question_text']: q for s in r.data['sections'] for q in s['questions']}

        r = expect(hr.post(f'{API}/forms/', {
            'code': 'KH-PROBATION-2027', 'name': 'ការវាយតម្លៃរយៈពេលសាកល្បងការងារ (Probation Review)',
            'evaluation_type_id': EvaluationType.objects.get(code='PROBATION').id, 'default_scale_id': scale,
            'status': 'PUBLISHED', 'sections': [
                {'title': 'Work', 'title_km': 'ការងារ', 'weight': 100, 'questions': [
                    rating('Learns the job quickly', 'រៀនការងារបានលឿន', 'TECH'),
                    rating('Works with the team', 'សហការជាមួយក្រុមបានល្អ', 'TEAM'),
                    rating('Follows the rules', 'គោរពវិន័យ និងបទបញ្ជាផ្ទៃក្នុង', 'COMM'),
                    {'question_text': 'Confirm the employment?', 'question_text_km': 'បញ្ជាក់ការងារជាបុគ្គលិកពេញសិទ្ធិ?',
                     'question_type': 'YES_NO', 'is_required': True, 'is_scored': False, 'visible_to': 'MANAGER'},
                ]}]}, format='json'), 201, "HR creates the probation form")
        S['probation_form'] = r.data['id']

    with section("វដ្តវាយតម្លៃគ្រូ", "Teacher evaluation cycle (students rate teachers)"):
        r = expect(hr.post(f'{API}/cycles/', {
            'code': 'KH-COURSE-S1-2026', 'name': 'ការវាយតម្លៃគ្រូបង្រៀន ឆមាសទី១ ២០២៦-២០២៧',
            'description': 'និស្សិតវាយតម្លៃគ្រូតាមមុខវិជ្ជា (អនាមិក)',
            'evaluation_type_id': EvaluationType.objects.get(code='COURSE').id, 'period_id': S['sem1'].id,
            'start_date': str(TODAY - timedelta(days=14)), 'end_date': str(TODAY + timedelta(days=40)),
            'evaluator_deadline': str(TODAY + timedelta(days=20)), 'is_anonymous': True}, format='json'),
            201, "HR creates the course evaluation cycle")
        cycle = EvaluationCycle.objects.get(pk=r.data['id'])
        S['course_cycle'] = cycle.id
        # Students are not in a department, so PKG_EVALUATION.generate_assignments cannot pair them
        # with their teachers: the pairs come from the course enrolments.
        CycleForm.objects.create(cycle=cycle, form_id=S['course_form'], relationship_type='STUDENT', weight_in_final=100)
        hr_user = User.objects.get(username='hr.sopheap')
        with transaction.atomic():
            for code, (offering, teacher, students) in S['offerings'].items():
                for student in students:
                    asg = EvaluationAssignment.objects.create(
                        cycle=cycle, evaluatee=User.objects.get(username=teacher),
                        evaluator=User.objects.get(username=student), relationship_type='STUDENT',
                        form_id=S['course_form'], course_offering_id=offering, status='PENDING',
                        assignment_source='MANUAL', assigned_by=hr_user, due_date=cycle.evaluator_deadline)
                    Notification.objects.create(
                        user=asg.evaluator, template_code='ASSIGNMENT_CREATED', title=f"វាយតម្លៃគ្រូ {code}",
                        message=f'សូមវាយតម្លៃគ្រូបង្រៀនសម្រាប់មុខវិជ្ជា {code} មុនថ្ងៃ {cycle.evaluator_deadline}។',
                        link_url='/my-evaluations', entity_type='ASSIGNMENT', entity_id=asg.id, status='SENT')
            cycle.status = 'OPEN'
            cycle.save(update_fields=['status'])
        check("18 student evaluations assigned",
              EvaluationAssignment.objects.filter(cycle=cycle).count() == 18)

        q = S['course_q']
        done = 0
        for code, (offering, teacher, students) in S['offerings'].items():
            for student, value in zip(students, COURSE_RATINGS[code]):
                if value is None:
                    continue
                client = login(student)
                mine = [a for a in client.get(f'{API}/evaluations/my/').data
                        if a['cycle_id'] == cycle.id and a['evaluatee_name'] and
                        EvaluationAssignment.objects.get(pk=a['id']).course_offering_id == offering]
                answers = [{'question_id': q[t]['id'], 'rating_value': value} for t in (
                    'Explains the lesson clearly', 'Gives useful examples', 'Knows the subject well',
                    'Listens to students')]
                answers += [{'question_id': q['How often did you attend?']['id'],
                             'option_id': q['How often did you attend?']['options'][0 if value >= 4 else 1]['id']},
                            {'question_id': q['What should the teacher keep doing?']['id'],
                             'text_value': 'បន្តផ្តល់លំហាត់អនុវត្ត' if value >= 4 else 'សូមពន្យល់យឺតៗជាងនេះ'}]
                r = client.post(f"{API}/evaluations/{mine[0]['evaluation_id']}/submit/", {
                    'overall_comment': f'មតិរបស់និស្សិតលើមុខវិជ្ជា {code}', 'answers': answers}, format='json')
                done += expect(r, 200, f"{student} rates {teacher} in {code}: {value}").status_code == 200
        check("16 of 18 students answered (2 still to do)", done == 16, done)

        expect(hr.post(f'{API}/cycles/{cycle.id}/calculate-results/'), 200, "calculate the teachers' results")
        for teacher in ('teacher.kosal', 'teacher.chantha'):
            result = EvaluationResult.objects.get(cycle=cycle, evaluatee__username=teacher)
            expect(hr.post(f'{API}/results/{result.id}/approve/', {'comment': 'HR យល់ព្រម'}, format='json'), 200,
                   f"HR approves {teacher}: {result.final_score} ({result.final_grade})")
        expect(hr.post(f'{API}/cycles/{cycle.id}/publish-results/'), 200, "publish the teachers' results")
        kosal = login('teacher.kosal')
        mine = [x for x in kosal.get(f'{API}/results/my/').data if x['cycle_id'] == cycle.id]
        given = [v for c, (_, t, _) in S['offerings'].items() if t == 'teacher.kosal'
                 for v in COURSE_RATINGS[c] if v is not None]
        want = round(sum(given) / len(given), 3)
        check(f"ស៊ិន កុសល sees his result: average of {len(given)} student answers = {want}",
              mine and abs(float(mine[0]['final_score']) - want) < 0.002, mine)
        expect(kosal.post(f"{API}/results/{mine[0]['id']}/acknowledge/", {'comment': 'អរគុណនិស្សិតទាំងអស់'},
                          format='json'), 200, "he acknowledges it")

    with section("វដ្តពាក់កណ្តាលឆ្នាំ (កំពុងដំណើរការ)", "Mid-year cycle, still open"):
        net = OrgUnit.objects.get(code='KH-NET').id
        annual = EvaluationForm.objects.get(code='KH-ANNUAL-2026').id
        r = expect(hr.post(f'{API}/cycles/', {
            'code': 'KH-MIDYEAR-2027-NET', 'name': 'វដ្តវាយតម្លៃពាក់កណ្តាលឆ្នាំ ២០២៧ - ដេប៉ាតឺម៉ង់បណ្តាញ',
            'description': 'ការវាយតម្លៃពាក់កណ្តាលឆ្នាំ (ខ្លួនឯង និងអ្នកគ្រប់គ្រង)',
            'evaluation_type_id': EvaluationType.objects.get(code='PERFORMANCE').id, 'period_id': S['sem1'].id,
            'start_date': str(TODAY - timedelta(days=30)), 'end_date': str(TODAY + timedelta(days=60)),
            'self_review_deadline': str(TODAY - timedelta(days=3)),
            'evaluator_deadline': str(TODAY + timedelta(days=21)),
            'cycle_forms': [{'relationship_type': 'SELF', 'form_id': annual, 'weight_in_final': 30},
                            {'relationship_type': 'MANAGER', 'form_id': annual, 'weight_in_final': 70}],
            'org_unit_ids': [net]}, format='json'), 201, "HR creates the mid-year cycle for the Network department")
        cycle = r.data['id']
        S['mid_cycle'] = cycle
        r = expect(hr.post(f'{API}/cycles/{cycle}/generate-assignments/'), 200, "generate assignments")
        check("4 self + 3 manager reviews", r.data['assignments_generated'] == 7, r.data['assignments_generated'])

        form_q = {q.question_text: q for q in FormQuestion.objects.filter(section__form__code='KH-ANNUAL-2026')}

        def annual_answers(value):
            single = list(form_q['Delivers on time?'].options.all())
            multi = list(form_q['Main strengths'].options.all())
            return ([{'question_id': form_q[t].id, 'rating_value': value} for t in (
                'Communicates clearly', 'Works well with the team', 'Technical skill', 'Solves problems')] +
                [{'question_id': form_q['Delivers on time?'].id, 'option_id': single[0].id},
                 {'question_id': form_q['Main strengths'].id, 'option_ids': [multi[0].id, multi[2].id]},
                 {'question_id': form_q['Would you work with them again?'].id, 'bool_value': True}])

        def task(username, relationship, evaluatee):
            return next(a for a in login(username).get(f'{API}/evaluations/my/').data
                        if a['cycle_id'] == cycle and a['relationship_type'] == relationship
                        and a['evaluatee_id'] == User.objects.get(username=evaluatee).id)

        for who, value in (('ouk.vichea', 4), ('mgr.sokha', 4)):
            expect(login(who).post(f"{API}/evaluations/{task(who, 'SELF', who)['evaluation_id']}/submit/", {
                'overall_comment': 'វាយតម្លៃខ្លួនឯងពាក់កណ្តាលឆ្នាំ', 'answers': annual_answers(value)}, format='json'),
                200, f"{who} submits the self-review")
        expect(login('mgr.sokha').post(
            f"{API}/evaluations/{task('mgr.sokha', 'MANAGER', 'ouk.vichea')['evaluation_id']}/submit/", {
                'overall_comment': 'វិជ្ជាធ្វើការបានល្អ', 'answers': annual_answers(5)}, format='json'),
            200, "manager សុខា reviews វិជ្ជា")
        expect(login('net.socheat').put(
            f"{API}/evaluations/{task('net.socheat', 'SELF', 'net.socheat')['evaluation_id']}/answers/", {
                'overall_comment': 'កំពុងសរសេរ...', 'answers': annual_answers(3)[:3]}, format='json'),
            200, "សុជាតិ saves a draft (in progress)")
        # ម៉ាលិស has not started: her self-review deadline has passed
        r = expect(hr.get(f'{API}/reports/summary/', {'cycle_id': cycle}), 200, "summary of the open cycle")
        late = [o['evaluator_name'] for o in r.data['overdue_assignments']]
        check("late self-reviews show as overdue (សុជាតិ, ម៉ាលិស)", len(late) == 2, late)
        expect(hr.post(f'{API}/cycles/{cycle}/remind/'), 200, "HR sends reminders")

        sql("INSERT INTO reminder_rules (cycle_id, template_code, days_before_due, target_status) "
            "VALUES (%s, 'DEADLINE_REMINDER', 7, 'PENDING')", (cycle,))
        sql("INSERT INTO reminder_rules (cycle_id, template_code, days_before_due, target_status) "
            "VALUES (%s, 'DEADLINE_REMINDER', 1, 'IN_PROGRESS')", (cycle,))
        sokha = User.objects.get(username='mgr.sokha').id
        for evaluatee, nominee, status in (('ouk.vichea', 'net.socheat', 'APPROVED'),
                                           ('ouk.vichea', 'net.malis', 'APPROVED'),
                                           ('net.socheat', 'ouk.vichea', 'PENDING'),
                                           ('net.malis', 'net.socheat', 'REJECTED')):
            sql("INSERT INTO peer_nominations (cycle_id, evaluatee_id, nominee_id, status, reviewed_by, reviewed_at) "
                "VALUES (%s, %s, %s, %s, %s, %s)",
                (cycle, User.objects.get(username=evaluatee).id, User.objects.get(username=nominee).id, status,
                 None if status == 'PENDING' else sokha, None if status == 'PENDING' else timezone.now()))
        check("2 reminder rules and 4 peer nominations saved", True)

    with section("វដ្តសាកល្បងការងារ (ព្រាង)", "Probation cycle, not started"):
        r = expect(hr.post(f'{API}/cycles/', {
            'code': 'KH-PROBATION-2027', 'name': 'ការវាយតម្លៃរយៈពេលសាកល្បង ឆមាសទី២ ២០២៧',
            'description': 'សម្រាប់បុគ្គលិកថ្មីក្នុងដេប៉ាតឺម៉ង់បណ្តាញ',
            'evaluation_type_id': EvaluationType.objects.get(code='PROBATION').id, 'period_id': S['sem2'].id,
            'start_date': '2027-02-01', 'end_date': '2027-04-30', 'self_review_deadline': '2027-03-15',
            'evaluator_deadline': '2027-03-31',
            'cycle_forms': [{'relationship_type': 'SELF', 'form_id': S['probation_form'], 'weight_in_final': 20},
                            {'relationship_type': 'MANAGER', 'form_id': S['probation_form'], 'weight_in_final': 80}],
            'org_unit_ids': [OrgUnit.objects.get(code='KH-NET').id]}, format='json'), 201,
            "HR prepares the probation cycle")
        check("it stays a DRAFT with no assignments", r.data['status'] == 'DRAFT' and r.data['assignments_count'] == 0)

    with section("ផែនការអភិវឌ្ឍ", "Development plans"):
        comp = ids(Competency)
        plans = [
            ('sok.dara', 'TECH', 'ចូលរៀនវគ្គ AWS Cloud Practitioner', 'ថវិកាវគ្គសិក្សា', 120, 'IN_PROGRESS'),
            ('chan.bopha', 'TEAM', 'ដឹកនាំគម្រោងតូចមួយក្នុងឆមាសទី២',
             'ការណែនាំពីប្រធាន', 150, 'PLANNED'),
            ('keo.pisey', 'COMM', 'ធ្វើបទបង្ហាញប្រចាំខែនៅក្នុងក្រុម', None, 90, 'IN_PROGRESS'),
            ('lim.rithy', 'PROB', 'ចូលរួមសិក្ខាសាលាដោះស្រាយបញ្ហា', 'ពេលវេលាចូលរួម', 60, 'PLANNED'),
            ('mgr.vannak', 'TEAM', 'រៀបចំការប្រជុំក្រុមប្រចាំសប្តាហ៍', None, 30, 'DONE'),
        ]
        review = EvaluationCycle.objects.get(code='KH-REVIEW-2026')
        for username, code, action, support, days, status in plans:
            user = User.objects.get(username=username)
            result = EvaluationResult.objects.get(cycle=review, evaluatee=user)
            sql("INSERT INTO development_plans (user_id, result_id, competency_id, action, support_needed, "
                "target_date, status) VALUES (%s, %s, %s, %s, %s, %s, %s)",
                (user.id, result.id, comp.get(code), action, support, TODAY + timedelta(days=days), status))
        check("5 development plans linked to the published results", True)

    with section("ឯកសារភ្ជាប់", "Attachments"):
        pdf = (b'%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[]/Count 0>>'
               b'endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n')
        appeal = Appeal.objects.get(result__evaluatee__username='keo.pisey')
        for entity_type, entity_id, name, data, mime, is_image, who in (
                ('APPEAL', appeal.id, 'ភស្តុតាងគម្រោង.pdf', pdf, 'application/pdf', 0, 'keo.pisey'),
                ('EVALUATION', Evaluation.objects.filter(
                    assignment__cycle=EvaluationCycle.objects.get(code='KH-REVIEW-2026'),
                    assignment__relationship_type='SELF', assignment__evaluator__username='sok.dara').first().id,
                 'រូបថតគម្រោង.png', base.PNG_1PX, 'image/png', 1, 'sok.dara')):
            sql("INSERT INTO attachments (entity_type, entity_id, file_name, file_data, mime_type, file_size, "
                "is_image, width, height, checksum_sha256, uploaded_by) "
                "VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)",
                (entity_type, entity_id, name, data, mime, len(data), is_image, 1 if is_image else None,
                 1 if is_image else None, hashlib.sha256(data).hexdigest(), User.objects.get(username=who).id))
        check("2 attachments saved (a PDF on an appeal, an image on an evaluation)", True)

    with section("ពិនិត្យតារាង", "Every table has data"):
        with connection.cursor() as cur:
            cur.execute("SELECT table_name FROM user_tables WHERE table_name NOT LIKE 'AUTH%' "
                        "AND table_name NOT LIKE 'DJANGO%' ORDER BY 1")
            empty = []
            for (table,) in cur.fetchall():
                cur.execute(f'SELECT COUNT(*) FROM "{table}"')
                if cur.fetchone()[0] == 0:
                    empty.append(table)
        check("no application table is empty", not empty, empty)


if __name__ == '__main__':
    if '--reset' in sys.argv:
        from khmer_reset_data import reset
        reset()
        base.run()
    elif not User.objects.filter(username='hr.sopheap').exists():
        raise SystemExit("Run khmer_system_check.py first (or use --reset).")
    elif EvaluationCycle.objects.filter(code='KH-COURSE-S1-2026').exists():
        raise SystemExit("This seed was already added. Use --reset to start again.")
    run_seed()
    sys.exit(0 if base.summary() else 1)
