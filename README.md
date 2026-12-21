# Pelli Stanalu

Pelli Stanalu helps wedding planners and families seat hundreds of guests and adapt when plans change at the last minute. It accounts for table capacity, wheelchair access, warm seats for elders, and relatives who need to sit apart. When a new family RSVPs or a table becomes unavailable, it uses the published seating plan to minimize how many guests have to move.

Built for **AWS Winter Hacks** with React, Python, Google OR-Tools, and AWS.

[Open the hosted seating demo](https://staging.d2vt4gzv3fa3li.amplifyapp.com/)

## Try the planner

1. Load the sample wedding or upload a guest CSV.
2. Review the hall layout and generate a seating plan. The floor plan shows table assignments and seating compromises.
3. Open **Drama Graph** to inspect friendships and conflicts. The **Peace Score** summarizes the plan's trade-offs.
4. Publish the current plan as a baseline. In **Chaos Lab**, try adding late guests, closing a table, or simulating a heater failure.
5. Review who moved and who kept their seat before publishing the revised plan.

The hosted demo uses the family-seating workflow. Open **Late change → What-if simulator** after publishing a baseline. In one live staging test, the guest count grew from **405 to 411** and **three existing guests moved**.

## How the solver works

Google OR-Tools CP-SAT searches for a plan within the available table and accessibility capacity. It considers family groups, friendships, conflicts, and warmth. For late changes, it uses the earlier assignments as a baseline and applies a penalty for moving guests. The planner shows compromises so the organizer can review the result.

## How we used AWS

| Tool or service | Role |
| --- | --- |
| **AWS Amplify Hosting** | Serves the React frontend. |
| **Amazon API Gateway** | Exposes the HTTP endpoints for planning and re-planning. |
| **AWS Lambda and Amazon ECR** | Runs the Python API and OR-Tools solver in a container image stored in ECR. |
| **AWS Step Functions** | Orchestrates solver jobs. The planner can poll for the results of background runs. |
| **Amazon DynamoDB** | Stores versioned seating plans and planner state. |
| **AWS SAM CLI and Boto3** | Define and deploy the serverless stack, and connect the Python application to AWS services. |

See the [SAM template](infra/template.yaml) and [API contract](contract/CONTRACT.md).

## Run locally

From the repository root, start the local Python API in PowerShell.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r solver/requirements.txt
.\.venv\Scripts\python.exe -m backend.dev_server --port 3001
```

In another terminal, start the React app.

```powershell
Set-Location frontend
npm ci
$env:VITE_API_URL = 'http://127.0.0.1:3001'
npm run dev
```

Open the URL printed by Vite. The local API holds plan versions in memory for the duration of the server process.

For the guest CSV upload, use one row per guest.

```csv
name,family,accessible,coldSensitive
Asha Rao,Rao,false,true
Dev Shah,Shah,true,false
```

## Project structure

| Workstream | Folders |
| --- | --- |
| Guest experience and floor plan | `frontend/` |
| Seating optimization and tests | `solver/` |
| AWS backend and deployment | `backend/`, `infra/` |
| Relationship visualization, demo data, and documentation | `frontend/src/drama/`, `data/`, `docs/` |
| Shared data formats and examples | `contract/` |
