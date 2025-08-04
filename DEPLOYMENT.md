# PokerSync Backend Deployment Guide

## 📋 Pre-Deployment Checklist

- [ ] Backend code pushed to GitHub
- [ ] Node version 18+ specified in package.json
- [ ] Environment variables documented
- [ ] CORS configuration ready for production
- [ ] Health endpoint available at `/health`

## 🚀 Deployment Options

### Option 1: Render (Recommended - Free Tier Available)

#### Step-by-Step Instructions:

1. **Prepare your GitHub repository**
   ```bash
   cd backend
   git add .
   git commit -m "Prepare backend for deployment"
   git push origin main
   ```

2. **Create Render account**
   - Go to [render.com](https://render.com)
   - Sign up with GitHub for easier integration

3. **Deploy the service**
   - Click "New +" → "Web Service"
   - Connect your GitHub account if not already connected
   - Select your repository
   - Choose the backend directory if your repo contains both frontend and backend

4. **Configure the service**
   - **Name**: `pokersync-backend`
   - **Region**: Choose closest to your users
   - **Branch**: `main`
   - **Root Directory**: `backend` (if in monorepo)
   - **Environment**: `Node`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`

5. **Add environment variables**
   - Click "Advanced" → "Add Environment Variable"
   - Add:
     ```
     ALLOWED_ORIGINS = https://your-frontend.vercel.app
     NODE_ENV = production
     ```

6. **Create Web Service**
   - Select "Free" tier
   - Click "Create Web Service"
   - Wait for deployment (usually 2-5 minutes)

7. **Your backend URL will be**: `https://pokersync-backend.onrender.com`

### Option 2: Railway (Simple & Fast)

#### Step-by-Step Instructions:

1. **Install Railway CLI**
   ```bash
   npm install -g @railway/cli
   ```

2. **Login and initialize**
   ```bash
   cd backend
   railway login
   railway init
   ```

3. **Deploy**
   ```bash
   railway up
   ```

4. **Add environment variables**
   ```bash
   railway variables set ALLOWED_ORIGINS=https://your-frontend.vercel.app
   railway variables set NODE_ENV=production
   ```

5. **Get your deployment URL**
   ```bash
   railway open
   ```

### Option 3: Heroku (Paid plans only now)

#### Step-by-Step Instructions:

1. **Install Heroku CLI**
   - Download from [heroku.com/cli](https://devcenter.heroku.com/articles/heroku-cli)

2. **Create and deploy**
   ```bash
   cd backend
   heroku create pokersync-backend
   
   # Set environment variables
   heroku config:set ALLOWED_ORIGINS=https://your-frontend.vercel.app
   heroku config:set NODE_ENV=production
   
   # Deploy
   git push heroku main
   ```

3. **Enable session affinity for WebSockets**
   ```bash
   heroku features:enable http-session-affinity
   ```

### Option 4: Fly.io (Excellent for WebSockets)

#### Step-by-Step Instructions:

1. **Install Fly CLI**
   ```bash
   # macOS
   brew install flyctl
   
   # Windows
   powershell -Command "iwr https://fly.io/install.ps1 -useb | iex"
   
   # Linux
   curl -L https://fly.io/install.sh | sh
   ```

2. **Login and launch**
   ```bash
   cd backend
   fly auth login
   fly launch
   ```

3. **Configure fly.toml** (auto-generated, but verify):
   ```toml
   app = "pokersync-backend"
   primary_region = "dfw"

   [env]
     PORT = "8080"
     NODE_ENV = "production"

   [http_service]
     internal_port = 8080
     force_https = true
     auto_stop_machines = true
     auto_start_machines = true
   ```

4. **Set secrets**
   ```bash
   fly secrets set ALLOWED_ORIGINS=https://your-frontend.vercel.app
   ```

5. **Deploy**
   ```bash
   fly deploy
   ```

## 🔧 Environment Variables Reference

| Variable | Description | Example | Required |
|----------|-------------|---------|----------|
| `PORT` | Server port | `3001` | No (auto-set) |
| `ALLOWED_ORIGINS` | Comma-separated frontend URLs | `https://pokersync.vercel.app,https://www.pokersync.com` | Yes |
| `NODE_ENV` | Environment mode | `production` | Yes |

## 📡 Testing Your Deployment

### 1. Check Health Endpoint
```bash
curl https://your-backend-url.com/health
```

Expected response:
```json
{
  "status": "OK",
  "rooms": 0,
  "users": 0
}
```

### 2. Test WebSocket Connection

Create a test HTML file:
```html
<!DOCTYPE html>
<html>
<head>
    <script src="https://cdn.socket.io/4.5.4/socket.io.min.js"></script>
</head>
<body>
    <h1>WebSocket Test</h1>
    <div id="status">Connecting...</div>
    <script>
        const socket = io('https://your-backend-url.com');
        
        socket.on('connect', () => {
            document.getElementById('status').innerText = 'Connected! Socket ID: ' + socket.id;
            console.log('Connected to backend!');
        });
        
        socket.on('connect_error', (error) => {
            document.getElementById('status').innerText = 'Connection failed: ' + error.message;
            console.error('Connection error:', error);
        });
    </script>
</body>
</html>
```

### 3. Test CORS
```javascript
// Run in browser console on your frontend domain
fetch('https://your-backend-url.com/health')
  .then(res => res.json())
  .then(data => console.log('CORS test passed:', data))
  .catch(err => console.error('CORS test failed:', err));
```

## 🔄 Updating Your Deployment

### Render
```bash
git push origin main
# Render auto-deploys from GitHub
```

### Railway
```bash
railway up
```

### Heroku
```bash
git push heroku main
```

### Fly.io
```bash
fly deploy
```

## 🐛 Common Issues & Solutions

### Issue: "CORS error" in browser console
**Solution**: 
- Verify `ALLOWED_ORIGINS` includes your exact frontend URL
- Include protocol (`https://`)
- Don't include trailing slash
- For multiple origins: `https://app1.com,https://app2.com`

### Issue: "WebSocket connection failed"
**Solution**:
- Check if platform supports WebSockets (all recommended ones do)
- Verify backend is running: `curl https://your-backend.com/health`
- Check browser console for specific error messages

### Issue: "502 Bad Gateway" or "Application Error"
**Solution**:
- Check deployment logs for startup errors
- Verify all dependencies are in `package.json`
- Ensure `npm start` works locally
- Check if PORT environment variable is being used

### Issue: "Application crashes after inactivity"
**Solution**:
- Free tiers often sleep after inactivity
- Consider upgrading to paid tier for always-on service
- Implement a keep-alive ping from frontend

## 📊 Monitoring & Logs

### Render
- Dashboard → Your Service → "Logs" tab
- Real-time logs available

### Railway
```bash
railway logs
```

### Heroku
```bash
heroku logs --tail
```

### Fly.io
```bash
fly logs
```

## 🔐 Security Considerations

1. **Environment Variables**: Never commit `.env` files
2. **CORS**: Only allow your specific frontend domains
3. **Rate Limiting**: Consider adding for production:
   ```javascript
   const rateLimit = require('express-rate-limit');
   const limiter = rateLimit({
     windowMs: 15 * 60 * 1000, // 15 minutes
     max: 100 // limit each IP to 100 requests per windowMs
   });
   app.use(limiter);
   ```

## 📈 Scaling Considerations

### Current Limitations
- In-memory storage (data lost on restart)
- Single server instance
- No data persistence

### Future Improvements
1. **Add Redis** for session/room persistence
2. **Use PostgreSQL** for user data
3. **Implement horizontal scaling** with Redis adapter
4. **Add monitoring** (e.g., Sentry, LogRocket)

## 🎯 Next Steps

1. Deploy backend and note the URL
2. Update frontend `environment.prod.ts` with backend URL
3. Deploy frontend to Vercel
4. Update backend `ALLOWED_ORIGINS` with frontend URL
5. Test the complete application flow

## 📚 Additional Resources

- [Socket.io Deployment Guide](https://socket.io/docs/v4/deployment/)
- [Node.js Production Best Practices](https://nodejs.org/en/docs/guides/nodejs-docker-webapp/)
- [Render WebSocket Support](https://render.com/docs/web-services#websockets)
- [Railway WebSocket Guide](https://docs.railway.app/reference/websockets)