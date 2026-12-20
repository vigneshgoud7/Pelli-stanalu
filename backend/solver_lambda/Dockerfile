# Built from backend/ (see DockerContext in infra/template.yaml).
FROM public.ecr.aws/lambda/python:3.12

COPY solver_lambda/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY __init__.py ./backend/
COPY api/__init__.py api/cache.py ./backend/api/
COPY seating ./backend/seating
COPY solver_lambda/handler.py ./backend/solver_lambda/

CMD ["backend.solver_lambda.handler.handler"]
