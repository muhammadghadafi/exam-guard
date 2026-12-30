const http = require('http')
const app = require('../app')
const { initSocket } = require('../utils/socket')
const { resetDemo } = require('../services/demoService')
const port = process.env.PORT || 3000

if (!process.env.SECRET_KEY) {
    console.log('SECRET_KEY belum diisi di .env')
    process.exit(1)
}

const server = http.createServer(app)
initSocket(server)

const startServer = async () => {
    try {
        // versi demo: isi data contoh sebelum server dibuka, lalu diulang setiap 24 jam
        if (process.env.DEMO_MODE === 'true') {
            await resetDemo()
            setInterval(() => resetDemo().catch((err) => console.log(err)), 24 * 60 * 60 * 1000)
        }

        server.listen(port, () => {
            console.log(`http://localhost:${port}`)
        })
    } catch (err) {
        console.log(err)
        process.exit(1)
    }
}

startServer()
