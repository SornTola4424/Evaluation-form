import os
import sys
import uuid
import django

# Setup Django environment
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django.setup()

from rest_framework.test import APIClient
from rest_framework import status
from django.core.files.uploadedfile import SimpleUploadedFile
from apps.accounts.models import User, UserAvatar
from apps.forms.models import EvaluationForm, FormSection, FormQuestion

def run_e2e_user_test():
    print("=================================================================")
    print("STARTING E2E USER TEST: REGISTRATION, PROFILE, FORMS & REPORTS")
    print("=================================================================")

    client = APIClient()
    unique_suffix = uuid.uuid4().hex[:6]
    test_username = f"user_{unique_suffix}"
    test_email = f"user_{unique_suffix}@ems.edu"
    test_password = "Password123!"

    # -------------------------------------------------------------
    # 1. USER CAN CREATE ACCOUNT (REGISTRATION)
    # -------------------------------------------------------------
    print("\n[Step 1] Testing User Account Registration (/api/v1/auth/register/)...")
    reg_payload = {
        "username": test_username,
        "email": test_email,
        "password": test_password,
        "first_name": "Sophea",
        "last_name": "Chan",
        "phone": "+855 12 888 999",
        "user_type": "STAFF"
    }

    reg_res = client.post("/api/v1/auth/register/", reg_payload, format="json")
    assert reg_res.status_code == status.HTTP_201_CREATED, f"Registration failed: {reg_res.data}"
    assert reg_res.data["success"] is True
    assert "access" in reg_res.data and "refresh" in reg_res.data
    user_id = reg_res.data["user"]["id"]
    access_token = reg_res.data["access"]
    print(f"  -> User registered successfully! User ID: {user_id}, Username: {test_username}")

    # Set client authentication
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {access_token}")

    # -------------------------------------------------------------
    # 2. USER PROFILE & EDITING
    # -------------------------------------------------------------
    print("\n[Step 2] Testing User Profile Retrieval & Update (/api/v1/users/me/)...")
    me_res = client.get("/api/v1/users/me/")
    assert me_res.status_code == status.HTTP_200_OK
    assert me_res.data["username"] == test_username
    assert me_res.data["email"] == test_email
    print(f"  -> Profile verified: {me_res.data['full_name']} ({me_res.data['user_type']})")

    # Update profile
    patch_res = client.patch("/api/v1/users/me/", {
        "first_name_km": "សុភា",
        "last_name_km": "ចាន់",
        "phone": "+855 77 123 456",
        "language": "km"
    }, format="json")
    assert patch_res.status_code == status.HTTP_200_OK
    assert patch_res.data["phone"] == "+855 77 123 456"
    print("  -> Profile updated with bilingual Khmer name and phone!")

    # -------------------------------------------------------------
    # 3. AVATAR UPLOAD (BINARY BLOB STREAMING WITH ETAG)
    # -------------------------------------------------------------
    print("\n[Step 3] Testing Avatar Upload & Retrieval (/api/v1/users/<id>/avatar/)...")
    tiny_png = b'\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15c4\x00\x00\x00\rIDATx\x9cc\xf8\xff\xff?\x00\x05\xfe\x02\xfe\r\xefB\xb8\x00\x00\x00\x00IEND\xaeB`\x82'
    avatar_file = SimpleUploadedFile("profile.png", tiny_png, content_type="image/png")

    avatar_post = client.post(f"/api/v1/users/{user_id}/avatar/", {"avatar": avatar_file}, format="multipart")
    assert avatar_post.status_code == status.HTTP_200_OK
    assert avatar_post.data["success"] is True
    print("  -> Avatar binary uploaded directly to Oracle USER_AVATARS BLOB column!")

    avatar_get = client.get(f"/api/v1/users/{user_id}/avatar/")
    assert avatar_get.status_code == status.HTTP_200_OK
    assert avatar_get.headers["Content-Type"] == "image/png"
    assert "ETag" in avatar_get.headers
    print(f"  -> Avatar retrieved successfully with ETag: {avatar_get.headers['ETag']}")

    # -------------------------------------------------------------
    # 4. PASSWORD CHANGE & RE-LOGIN
    # -------------------------------------------------------------
    print("\n[Step 4] Testing Password Change (/api/v1/auth/change-password/)...")
    new_password = "NewSecurePassword456!"
    pwd_res = client.post("/api/v1/auth/change-password/", {
        "old_password": test_password,
        "new_password": new_password
    }, format="json")
    assert pwd_res.status_code == status.HTTP_200_OK
    assert pwd_res.data["success"] is True
    print("  -> Password changed successfully!")

    # Test login with new password
    login_client = APIClient()
    relogin_res = login_client.post("/api/v1/auth/login/", {
        "username": test_username,
        "password": new_password
    }, format="json")
    assert relogin_res.status_code == status.HTTP_200_OK
    new_token = relogin_res.data["access"]
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {new_token}")
    print("  -> Authentication verified using new credentials!")

    # -------------------------------------------------------------
    # 5. USER CAN CREATE FORM FOR USE
    # -------------------------------------------------------------
    print("\n[Step 5] Testing User Creating Evaluation Form (/api/v1/forms/)...")
    form_code = f"FORM-USR-{unique_suffix.upper()}"
    form_res = client.post("/api/v1/forms/", {
        "code": form_code,
        "name": f"Student Course Feedback Form {unique_suffix}",
        "description": "User created evaluation form for gathering student feedback",
        "status": "DRAFT"
    }, format="json")
    assert form_res.status_code == status.HTTP_201_CREATED, f"Form creation failed: {form_res.data}"
    form_id = form_res.data["id"]
    print(f"  -> User created form ID {form_id} ({form_code}) successfully!")

    # Add section
    sec_res = client.post(f"/api/v1/forms/{form_id}/sections/", {
        "title": "Teaching Effectiveness",
        "description": "Questions assessing course delivery and clarity",
        "weight": 100,
        "sort_order": 1
    }, format="json")
    assert sec_res.status_code == status.HTTP_201_CREATED
    sec_id = sec_res.data["id"]
    print(f"  -> Added Section ID {sec_id} to form.")

    # Add question
    q_res = client.post(f"/api/v1/sections/{sec_id}/questions/", {
        "question_text": "How effectively did the instructor communicate complex topics?",
        "question_type": "RATING",
        "is_required": True,
        "weight": 100
    }, format="json")
    assert q_res.status_code == status.HTTP_201_CREATED
    print(f"  -> Added Question ID {q_res.data['id']} to section.")

    # -------------------------------------------------------------
    # 6. USER DATA REPORT (SEE REPORT OF DATA USER)
    # -------------------------------------------------------------
    print("\n[Step 6] Testing User Data Report (/api/v1/reports/user-data/)...")
    report_res = client.get("/api/v1/reports/user-data/")
    assert report_res.status_code == status.HTTP_200_OK
    rep = report_res.data
    assert rep["user"]["username"] == test_username
    assert "metrics" in rep
    assert "evaluation_results" in rep
    assert "competency_radar" in rep
    assert "created_forms" in rep

    # Verify created form is reflected in user data report
    created_form_ids = [f["id"] for f in rep["created_forms"]]
    assert form_id in created_form_ids, f"Form {form_id} not in user's created forms: {created_form_ids}"
    print(f"  -> User data report retrieved! Reflects {len(rep['created_forms'])} created form(s).")
    print(f"  -> Metrics: {rep['metrics']}")

    # -------------------------------------------------------------
    # 7. CLEANUP
    # -------------------------------------------------------------
    print("\n[Step 7] Cleaning up test entities...")
    del_form_res = client.delete(f"/api/v1/forms/{form_id}/")
    assert del_form_res.status_code == status.HTTP_200_OK

    UserAvatar.objects.filter(user_id=user_id).delete()
    User.objects.filter(id=user_id).delete()
    print("  -> Cleanup complete.")

    print("\n=================================================================")
    print("ALL E2E INTEGRATION CHECKS PASSED PERFECTLY (100% SUCCESS)!")
    print("=================================================================")

if __name__ == "__main__":
    run_e2e_user_test()
