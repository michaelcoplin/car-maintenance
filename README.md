# Car Maintenance Tracker

Maintenance and repair history for the household's vehicles, with invoice uploads.
React + Vite frontend, Python Lambda behind API Gateway, DynamoDB, Cognito (no MFA), CDK.

- `docs/specification.md`: what it does, fields, API, data model.
- `docs/architecture.md`: stack, AWS resources, hosting, deploy.
- `.kiro/steering/project.md`: short project notes for Kiro sessions.

```powershell
cd backend; python -m pytest -q
cd ..\frontend; npm install; npm run lint; npm test; npm run build
cd ..\infrastructure; python -m venv .venv; .\.venv\Scripts\python.exe -m pip install -r requirements.txt; cdk synth
```

Deploy steps are in `docs/architecture.md`.
