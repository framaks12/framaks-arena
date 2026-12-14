module.exports = {
  apps: [
    {
      name: "framaks-arena",
      script: "node_modules/next/dist/bin/next",
      args: "start -p 3000 -H 127.0.0.1",
      cwd: "/var/www/framaks-arena",
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      max_memory_restart: "512M",
      env: {
        NODE_ENV: "production",
        PORT: 3000,
        NEXT_PUBLIC_APP_URL: "https://arena.framaks.online",
        MPESA_CALLBACK_URL: "https://arena.framaks.online/api/mpesa/callback",
      },
    },
  ],
};
