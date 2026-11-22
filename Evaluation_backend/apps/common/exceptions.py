import re
import logging
from rest_framework.views import exception_handler
from rest_framework.response import Response
from rest_framework import status
from rest_framework.exceptions import APIException, ValidationError

logger = logging.getLogger(__name__)

class PayloadTooLargeException(APIException):
    status_code = status.HTTP_413_REQUEST_ENTITY_TOO_LARGE
    default_detail = "Uploaded file or image exceeds maximum allowed size."
    default_code = "payload_too_large"

def parse_oracle_error(exc):
    """
    Parse an oracledb DatabaseError or Django DatabaseError wrapping Oracle.
    ORA-20001 to ORA-20031 -> ValidationError (HTTP 400)
    ORA-20040 to ORA-20041 -> PayloadTooLargeException (HTTP 413)
    """
    msg = str(exc)
    match = re.search(r'ORA-(20\d{3}):\s*(.*?)(?:\n|ORA-|$)', msg)
    if match:
        code_num = int(match.group(1))
        message = match.group(2).strip()
        if 20001 <= code_num <= 20031:
            return ValidationError({"oracle_error": message, "code": f"ORA-{code_num}"})
        elif code_num in (20040, 20041):
            return PayloadTooLargeException(f"{message} (ORA-{code_num})")
    return None

def custom_exception_handler(exc, context):
    """
    Standard error envelope for the API:
    {
        "success": false,
        "error": {
            "code": "ValidationError",
            "status_code": 400,
            "message": "...",
            "details": {...}
        }
    }
    """
    # Check if this is an Oracle DatabaseError that needs translation
    ora_exc = parse_oracle_error(exc)
    if ora_exc is not None:
        exc = ora_exc

    response = exception_handler(exc, context)

    if response is not None:
        details = response.data
        if isinstance(details, dict):
            # If detail is simple string
            message = details.get('detail', "A validation or request error occurred.")
            if not isinstance(message, str):
                message = "Validation failed"
        elif isinstance(details, list):
            message = details[0] if details and isinstance(details[0], str) else "Validation failed"
        else:
            message = str(details)

        response.data = {
            "success": False,
            "error": {
                "code": exc.__class__.__name__,
                "status_code": response.status_code,
                "message": message,
                "details": details
            }
        }
    else:
        logger.exception("Unhandled server exception: %s", exc)
        response = Response({
            "success": False,
            "error": {
                "code": "InternalServerError",
                "status_code": 500,
                "message": str(exc),
                "details": None
            }
        }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    return response
