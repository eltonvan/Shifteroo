# TimeClock Compliance System

This project implements a timeclock system with compliance checking capabilities.

## Features:
- Core time tracking functionality (clock in/out, shift management)
- Employee and company management
- Audit logging
- Compliance validation for time entries and shifts
- RESTful API endpoints

## Project Structure:
```
timeclock-app/
├── backend/          # Django backend API
│   ├── apps/         # Individual Django apps
│   │   ├── companies/
│   │   ├── employees/
│   │   ├── timeclock/
│   │   └── compliance/
│   ├── manage.py
│   ├── requirements.txt
│   └── ...
└── frontend/         # React frontend application
    ├── src/
    ├── public/
    └── package.json
```

## Backend Requirements:
- Python 3.6+
- Django 6.0+
- Django REST Framework 3.17+

## Frontend Requirements:
- Node.js 14+
- React 18+