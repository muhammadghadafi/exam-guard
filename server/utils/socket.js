const { Server } = require('socket.io')
const { verifyToken } = require('../helpers/jwt')
const { User, Exam } = require('../models')

let io = null

// client guru: io(url, { auth: { access_token } }), lalu emit('monitor:join', examId)
const initSocket = (server) => {
    io = new Server(server, {
        cors: { origin: process.env.CLIENT_URL ? process.env.CLIENT_URL.split(',').map((el) => el.trim()) : '*' }
    })

    // hanya Admin & Guru yang boleh konek
    io.use(async (socket, next) => {
        try {
            const { access_token } = socket.handshake.auth
            const payload = verifyToken(access_token)
            const user = await User.findByPk(payload.id)

            if (!user || user.role === 'Siswa') {
                return next(new Error('Unauthorized'))
            }

            socket.data.user = { userId: user.id, role: user.role }
            next()
        } catch (err) {
            next(new Error('Unauthorized'))
        }
    })

    io.on('connection', (socket) => {
        socket.on('monitor:join', async (examId) => {
            try {
                const { userId, role } = socket.data.user
                const exam = await Exam.findByPk(examId)

                if (!exam || (role !== 'Admin' && exam.teacherId !== userId)) {
                    return socket.emit('monitor:error', { message: 'You dont have any access' })
                }

                socket.join(`exam-${exam.id}`)
                socket.emit('monitor:joined', { examId: exam.id })
            } catch (err) {
                socket.emit('monitor:error', { message: 'Invalid input' })
            }
        })

        socket.on('monitor:leave', (examId) => {
            socket.leave(`exam-${examId}`)
        })
    })
}

// kirim perubahan attempt ke guru yang sedang membuka monitor ujian tersebut
const emitAttemptUpdate = (attempt) => {
    if (!io) {
        return
    }

    io.to(`exam-${attempt.examId}`).emit('attempt:update', {
        id: attempt.id,
        examId: attempt.examId,
        studentId: attempt.studentId,
        status: attempt.status,
        violationCount: attempt.violationCount,
        startedAt: attempt.startedAt,
        finishedAt: attempt.finishedAt
    })
}

module.exports = { initSocket, emitAttemptUpdate }
