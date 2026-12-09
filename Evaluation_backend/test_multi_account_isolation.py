import os
import django
import pytest

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django.setup()

from rest_framework.test import APIClient
from apps.accounts.models import User
from apps.forms.models import EvaluationForm
from apps.cycles.models import EvaluationType

@pytest.mark.django_db
def test_multi_account_strict_data_isolation():
    """
    Rigorously test multi-account data isolation:
    - User A (acc1) creates Form A.
    - User B (acc2) has 0 forms and cannot see or edit Form A.
    - User B creates Form B.
    - User A only sees Form A.
    - User B only sees Form B.
    - User C (acc3) registers and starts with 0 forms (clean slate, zero default leakage).
    """
    eval_type = EvaluationType.objects.first()
    assert eval_type is not None, "EvaluationType must exist"

    # 1. Create User A (Acc 1)
    user_a = User.objects.filter(username="iso_user_a").first()
    if not user_a:
        user_a = User.objects.create_user(username="iso_user_a", email="iso_a@test.local", password="pass123")

    # 2. Create User B (Acc 2)
    user_b = User.objects.filter(username="iso_user_b").first()
    if not user_b:
        user_b = User.objects.create_user(username="iso_user_b", email="iso_b@test.local", password="pass123")

    # 3. Create User C (Acc 3)
    user_c = User.objects.filter(username="iso_user_c").first()
    if not user_c:
        user_c = User.objects.create_user(username="iso_user_c", email="iso_c@test.local", password="pass123")

    client_a = APIClient()
    client_a.force_authenticate(user=user_a)

    client_b = APIClient()
    client_b.force_authenticate(user=user_b)

    client_c = APIClient()
    client_c.force_authenticate(user=user_c)

    try:
        # A creates Form A
        res_create_a = client_a.post("/api/v1/forms/", {
            "code": "FORM-ISO-A",
            "name": "User A Private Form",
            "description": "Form created by User A",
            "evaluation_type_id": eval_type.id,
            "status": "DRAFT",
            "total_weight": "100.00"
        }, format="json")
        assert res_create_a.status_code == 201, f"Failed to create Form A: {res_create_a.data}"
        form_a_id = res_create_a.data["id"]

        # Check User A's forms list: contains Form A
        res_list_a = client_a.get("/api/v1/forms/")
        assert res_list_a.status_code == 200
        a_form_ids = [f["id"] for f in res_list_a.data]
        assert form_a_id in a_form_ids
        print(f"\n[PASS] User A created Form A (id={form_a_id}), seen in User A's list.")

        # Check User B's forms list: MUST NOT contain Form A
        res_list_b = client_b.get("/api/v1/forms/")
        assert res_list_b.status_code == 200
        b_form_ids = [f["id"] for f in res_list_b.data]
        assert form_a_id not in b_form_ids, "DATA LEAKAGE: User B saw User A's private form!"
        print("[PASS] User B does NOT see User A's form in forms list.")

        # User B attempts to access Form A detail directly: MUST BE 403 Forbidden
        res_detail_b = client_b.get(f"/api/v1/forms/{form_a_id}/")
        assert res_detail_b.status_code == 403, f"Expected 403 Forbidden, got {res_detail_b.status_code}"
        print("[PASS] User B blocked from accessing Form A details (403 Forbidden).")

        # User B attempts to edit Form A: MUST BE 403 Forbidden
        res_edit_b = client_b.put(f"/api/v1/forms/{form_a_id}/", {"name": "Hacked by B"}, format="json")
        assert res_edit_b.status_code == 403, f"Expected 403 Forbidden, got {res_edit_b.status_code}"
        print("[PASS] User B blocked from modifying Form A (403 Forbidden).")

        # User B attempts to delete Form A: MUST BE 403 Forbidden
        res_del_b = client_b.delete(f"/api/v1/forms/{form_a_id}/")
        assert res_del_b.status_code == 403, f"Expected 403 Forbidden, got {res_del_b.status_code}"
        print("[PASS] User B blocked from deleting Form A (403 Forbidden).")

        # User B creates Form B
        res_create_b = client_b.post("/api/v1/forms/", {
            "code": "FORM-ISO-B",
            "name": "User B Private Form",
            "description": "Form created by User B",
            "evaluation_type_id": eval_type.id,
            "status": "DRAFT",
            "total_weight": "100.00"
        }, format="json")
        assert res_create_b.status_code == 201
        form_b_id = res_create_b.data["id"]

        # Verify User B list has Form B, but NOT Form A
        res_list_b_after = client_b.get("/api/v1/forms/")
        b_ids = [f["id"] for f in res_list_b_after.data]
        assert form_b_id in b_ids
        assert form_a_id not in b_ids
        print(f"[PASS] User B sees ONLY Form B (id={form_b_id}), NOT Form A.")

        # Verify User A list has Form A, but NOT Form B
        res_list_a_after = client_a.get("/api/v1/forms/")
        a_ids = [f["id"] for f in res_list_a_after.data]
        assert form_a_id in a_ids
        assert form_b_id not in a_ids
        print(f"[PASS] User A sees ONLY Form A, NOT Form B.")

        # Verify User C (clean registered account) has 0 forms
        res_list_c = client_c.get("/api/v1/forms/")
        assert res_list_c.status_code == 200
        assert len(res_list_c.data) == 0, f"Expected 0 forms for new User C, found {len(res_list_c.data)}"
        print("[PASS] User C starts with 0 forms (clean slate, zero default leakage).")

        # --- REPORTS ISOLATION TESTS ---
        # User A summary reports: contains ONLY Form A
        rep_a = client_a.get("/api/v1/reports/summary/")
        assert rep_a.status_code == 200
        rep_a_fids = [f["id"] for f in rep_a.data["forms"]]
        assert form_a_id in rep_a_fids
        assert form_b_id not in rep_a_fids
        print("[PASS] User A reports summary contains ONLY Form A.")

        # User B summary reports: contains ONLY Form B
        rep_b = client_b.get("/api/v1/reports/summary/")
        assert rep_b.status_code == 200
        rep_b_fids = [f["id"] for f in rep_b.data["forms"]]
        assert form_b_id in rep_b_fids
        assert form_a_id not in rep_b_fids
        print("[PASS] User B reports summary contains ONLY Form B.")

        # User C summary reports: 0 forms
        rep_c = client_c.get("/api/v1/reports/summary/")
        assert rep_c.status_code == 200
        assert len(rep_c.data["forms"]) == 0
        print("[PASS] User C reports summary has 0 forms (clean slate).")

        # User B attempts to view detailed report of Form A: MUST BE 403 Forbidden
        rep_detail_b = client_b.get(f"/api/v1/reports/forms/{form_a_id}/")
        assert rep_detail_b.status_code == 403, f"Expected 403 Forbidden for User B accessing Form A report, got {rep_detail_b.status_code}"
        print("[PASS] User B blocked from accessing Form A detailed reports (403 Forbidden).")

    finally:
        # Cleanup test records
        EvaluationForm.objects.filter(code__in=["FORM-ISO-A", "FORM-ISO-B"]).delete()
        User.objects.filter(username__in=["iso_user_a", "iso_user_b", "iso_user_c"]).delete()
        print("[CLEANUP] Test accounts and forms removed cleanly.")

if __name__ == '__main__':
    test_multi_account_strict_data_isolation()
    print("\n>>> ALL MULTI-ACCOUNT ISOLATION ASSERTIONS PASSED WITH ZERO LEAKAGE! <<<")
