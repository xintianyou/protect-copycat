module.exports = {
    apps: [
        {
            name: 'protect-copycat',
            cwd: __dirname,
            script: 'dist/main.js',
            interpreter: process.execPath,
            node_args: '--env-file-if-exists=.env',
            exec_mode: 'fork',
            instances: 1,
            env: { NODE_ENV: 'production' },
            kill_timeout: 10000,
            restart_delay: 2000,
        },
    ],
};
