# AI-Assisted Billing System

This workspace contains a beginner-friendly starter structure for a full-stack project.

## Why this project is split into two folders

A full-stack app usually has two main parts:

- Frontend: what the user sees and interacts with in the browser
- Backend: the server that processes data, handles business logic, and talks to databases

Keeping them in separate folders makes the project easier to understand and maintain.

## Project structure

```text
ai-assisted-billing-system/
├── README.md
├── .gitignore
├── frontend/
│   ├── package.json
│   ├── index.html
│   ├── vite.config.js
│   └── src/
│       ├── main.jsx
│       ├── App.jsx
│       └── index.css
└── backend/
    ├── package.json
    └── server.js
```

## Folder and file explanations

### Root folder

- README.md: explains the project structure and helps you understand each folder and file.
- .gitignore: tells Git which files should be ignored, such as node_modules and build output.

### frontend/

This folder contains everything related to the user interface.

- package.json: defines the frontend tools and dependencies, such as React and Vite.
- index.html: the main HTML file that Vite loads in the browser.
- vite.config.js: simple Vite configuration so React works correctly.
- src/: the place for your React source code.
  - main.jsx: the entry point for the React app. It mounts the app into the browser.
  - App.jsx: the main React component where you will build the billing UI later.
  - index.css: styling for the app.

### backend/

This folder contains the server-side code.

- package.json: defines the backend dependencies, such as Express.
- server.js: the main Node.js server file. It starts the API server and defines basic routes.

## Beginner-friendly learning note

At this stage, the goal is not to build advanced features. The goal is to learn how these pieces fit together:

- The frontend sends requests to the backend.
- The backend receives those requests and responds.
- Later, you can connect a database and add real billing logic.
