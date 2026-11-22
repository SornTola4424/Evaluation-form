from django.core.management.base import BaseCommand
from apps.accounts.models import User, Role, UserRole

class Command(BaseCommand):
    help = 'Initialize default administrator account'

    def handle(self, *args, **options):
        admin_user = User.objects.filter(username='admin').first()
        if not admin_user:
            admin_user = User.objects.create_superuser(
                username='admin',
                email='admin@evaluation.local',
                password='admin123',
                first_name='System',
                last_name='Admin',
                employee_code='EMP-0001'
            )
            self.stdout.write(self.style.SUCCESS(f'Created superuser: {admin_user.username}'))
        else:
            admin_user.set_password('admin123')
            admin_user.is_staff = True
            admin_user.is_superuser = True
            admin_user.save()
            self.stdout.write(self.style.SUCCESS(f'Updated superuser: {admin_user.username}'))

        super_role = Role.objects.filter(code='SUPER_ADMIN').first()
        if super_role:
            UserRole.objects.get_or_create(user=admin_user, role=super_role)
            self.stdout.write(self.style.SUCCESS('Assigned SUPER_ADMIN role.'))

        self.stdout.write(self.style.SUCCESS(f'Admin setup complete. Roles: {admin_user.get_role_codes()}'))
