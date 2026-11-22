from django.test.runner import DiscoverRunner

class ExistingDBTestRunner(DiscoverRunner):
    """
    Test runner that executes tests against the existing Oracle schema (SORNTOLA)
    without attempting to execute SYSDBA operations like CREATE TABLESPACE.
    """
    def setup_databases(self, **kwargs):
        return None

    def teardown_databases(self, old_config, **kwargs):
        pass
