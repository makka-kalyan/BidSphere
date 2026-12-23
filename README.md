# BidSphere - Real-Time Auction Platform

BidSphere is a scalable real-time auction platform designed to enable users to create auctions, participate in live bidding, and manage secure transactions.

## Project Overview

BidSphere aims to deliver a reliable auction experience with real-time bid synchronization, secure authentication, and scalable backend infrastructure.

## Tech Stack

**Frontend**

- React.js
- Vite
- Tailwind CSS
- Redux Toolkit
- Axios

**Backend**

- Node.js
- Express.js
- MongoDB
- Mongoose
- JWT Authentication
- HTTP-only Cookies

**Infrastructure**

- Docker
- Nginx
- Git

## Current Features

- User registration and login
- Secure password hashing
- JWT-based authentication
- HTTP-only cookie authentication
- Protected API routes
- Authentication rate limiting
- MongoDB integration
- Backend health monitoring
- Docker configuration

## Project Structure

BidSphere/
|-- backend/
| |-- src/
| | |-- config/
| | |-- controllers/
| | |-- middleware/
| | |-- models/
| | |-- modules/
| | |-- routes/
| | `-- utils/
|   `-- Dockerfile
|-- frontend/
| |-- src/
| | |-- components/
| | |-- features/
| | |-- pages/
| | |-- redux/
| | `-- services/
|   `-- Dockerfile
|-- docker-compose.yml
`-- README.md

## Getting Started

### 1. Clone the repository

```bash
git clone https://github.com/makka-kalyan/BidSphere.git
cd BidSphere
```

### 2. Backend setup

```bash
cd backend
npm install
```

Configure your backend `.env` using `.env.example`.

Start backend:

```bash
npm run dev
```

### 3. Frontend setup

Open another terminal:

```bash
cd frontend
npm install
npm run dev
```

Frontend: http://localhost:5173

Backend: http://localhost:5000

## Project Status

Currently under active development. Real-time bidding, auction management, notifications, and payment integration are planned development milestones.

## Author

**Makka Kalyan**

GitHub: https://github.com/makka-kalyan
