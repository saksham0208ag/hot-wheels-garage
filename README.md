# HOT WHEELS GARAGE

Premium full-stack collection management for Hot Wheels collectors.

## Requirements

- Node.js 18+
- MongoDB (local MongoDB or MongoDB Atlas)

## Setup

1. Install dependencies:

   ```powershell
   npm run install:all
   ```

2. Copy the environment example to the backend directory:

   ```powershell
   Copy-Item .env.example backend\.env
   ```

3. Edit `backend\.env`:

   ```env
   MONGODB_URI=mongodb://127.0.0.1:27017/hot-wheels-garage
   PORT=5000
   CLIENT_ORIGIN=http://localhost:5173
   ```

   For Atlas, set `MONGODB_URI` to your Atlas connection string. The database user and password are required by Atlas; never commit the `.env` file.

4. Run both frontend and API:

   ```powershell
   npm start
   ```

   Or run the watch-mode development servers:

   ```powershell
   npm run dev
   ```

   Open `http://localhost:5173`.

   To open the app from another device on the same Wi-Fi/LAN, run `npm start` and open the Network URL printed by Vite. On this computer it is normally:

   ```text
   http://192.168.1.147:5173
   ```

   The IP address may change after reconnecting to Wi-Fi. Run `ipconfig` and use the IPv4 address for your active Wi-Fi adapter. Keep the laptop and mobile device on the same network. If Windows Firewall blocks the connection, allow inbound TCP port `5173` for the private network.

## Production build

```powershell
npm run build
```

The frontend output is in `frontend/dist`. The API runs from `backend/src/server.js`.

## Main API

- `/api/cars`, `/api/categories`, `/api/releases`, `/api/rarity`, `/api/wishlist`
- `/api/prices`, `/api/settings`
- `/api/dashboard`, `/api/analytics`, `/api/duplicates`
- `/api/backup`, `/api/restore`, `/api/export/csv`

## Automatic official release updates

The API automatically syncs vehicle listings from the official Mattel Shop New Arrivals, Premium, and Collector collections at startup and every hour. The source host is allowlisted to `shop.mattel.com`; no external API key is required.

A GitHub Actions workflow in `.github/workflows/release-sync.yml` also calls the public sync endpoint hourly. This keeps updates running when the free Render service sleeps between requests. GitHub Actions scheduling may be delayed by a few minutes during periods of heavy load.

To override the official source URL list, set `HOT_WHEELS_RELEASE_SOURCE_URL` in `backend\.env` to a comma-separated list of `shop.mattel.com` collection JSON URLs. The dashboard bell shows unread official releases and clears the red dot when opened.

All collection data persists in MongoDB. The app is intentionally single-user and has no mandatory authentication.

## Permanent free internet hosting

The recommended free setup is:

- **Vercel** for the React frontend
- **Render** for the Express API
- **MongoDB Atlas** for persistent database storage

### 1. Create the database

1. Create a free MongoDB Atlas cluster.
2. Create a database user and allow network access from `0.0.0.0/0` for the free hosting setup.
3. Copy the Atlas connection string and replace the username/password placeholders.

### 2. Deploy the API to Render

1. Push this project to GitHub.
2. In Render, create a Blueprint from the repository.
3. Render will read `render.yaml`.
4. Set `MONGODB_URI` to your Atlas connection string.
5. Set `CLIENT_ORIGIN` to your future Vercel URL, for example `https://hot-wheels-garage.vercel.app`.

Render's free web service sleeps after inactivity and may take about a minute to wake.

### 3. Deploy the frontend to Vercel

1. Import the same GitHub repository into Vercel.
2. Set the Vercel project root directory to `frontend`.
3. Set `VITE_API_URL` to the Render API URL, including `/api`, for example:

   ```text
   https://hot-wheels-garage-api.onrender.com/api
   ```

4. Deploy and copy the generated Vercel URL.
5. Update Render's `CLIENT_ORIGIN` with that exact Vercel URL.

The frontend will then be accessible from any internet-connected device. MongoDB Atlas keeps collection data persistent.
