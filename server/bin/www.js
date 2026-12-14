const http = require('http')
const app = require('../app')
const { initSocket } = require('../utils/socket')
const port = process.env.PORT || 3000

if (!process.env.SECRET_KEY) {
    console.log('SECRET_KEY belum diisi di .env')
    process.exit(1)
}

const server = http.createServer(app)
initSocket(server)

server.listen(port, () => {
    console.log(`http://localhost:${port}`)
})
