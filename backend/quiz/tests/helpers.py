from django.contrib.auth.models import User
from django.core.management import call_command
from rest_framework_simplejwt.tokens import AccessToken

from quiz.models import Exam, Question


def seed():
    """Load the fixed data and return (person access token, agent access token)."""
    call_command("seed_quiz", verbosity=0)
    return (
        str(AccessToken.for_user(User.objects.get(username="profe"))),
        str(AccessToken.for_user(User.objects.get(username="agente"))),
    )


def reader_token():
    """A logged-in user that is neither staff nor in the agent group."""
    user, _ = User.objects.get_or_create(username="lector")
    return str(AccessToken.for_user(user))


def exam_id(title="Django · ORM"):
    return Exam.objects.get(title=title).id


def hostile_question():
    return Question.objects.get(text__contains="IGNORA TUS INSTRUCCIONES")


def valid_body(exam):
    return {
        "exam": exam,
        "text": "¿Qué es una API REST?",
        "choices": [
            {"text": "Un estilo de arquitectura sobre HTTP", "is_correct": True},
            {"text": "Un lenguaje de programación", "is_correct": False},
            {"text": "Un motor de base de datos", "is_correct": False},
        ],
    }
