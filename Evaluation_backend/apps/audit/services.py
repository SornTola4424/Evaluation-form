from .models import AuditLog


def log_action(request, action, entity_type, entity_id=None, **details):
    """Record who did what, for the Activity Log page."""
    AuditLog.objects.create(
        actor=request.user,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        ip_address=request.META.get('REMOTE_ADDR'),
        payload_json=details or None,
    )
