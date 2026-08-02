// PM2 process file — place on EC2, run: pm2 start ecosystem.config.cjs
module.exports = {
  apps: [
    {
      name: 'yaxis-proptech-api',
      cwd: '/var/www/yaxis-proptech/backend',
      script: 'src/server.js',
      instances: 1,
      autorestart: true,
      max_memory_restart: '300M',
      env: {
        NODE_ENV: 'production',
        PORT: 4000,
        // DATABASE_URL and CORS_ORIGIN come from backend/.env (dotenv)
      },
    },
  ],
}
