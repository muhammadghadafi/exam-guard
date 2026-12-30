const http = require('http')
const app = require('../app')
const { initSocket } = require('../utils/socket')
const { checkDemoDatabase } = require('../services/demoService')
const port = process.env.PORT || 3000

if (!process.env.SECRET_KEY) {
    console.log('SECRET_KEY belum diisi di .env')
    process.exit(1)
}

// versi demo: server tidak mau menyala kalau database-nya bukan database demo
if (process.env.DEMO_MODE === 'true') {
    checkDemoDatabase()
}

const server = http.createServer(app)
initSocket(server)

server.listen(port, () => {
    console.log(`http://localhost:${port}`)
})
