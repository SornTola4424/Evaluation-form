import pytest

@pytest.fixture(scope='session')
def django_db_setup():
    """
    Reuse existing Oracle schema (SORNTOLA) during pytest execution
    without attempting to execute SYSDBA DDL commands like CREATE TABLESPACE.
    """
    pass
