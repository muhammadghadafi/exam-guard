// jumlah data contoh. Setelah resetDemo, id data contoh selalu 1 sampai jumlah ini
const totalSamples = {
    users: require('../data/users.json').length + require('../data/demoAttempts.json').length,
    classes: require('../data/classes.json').length,
    subjects: require('../data/subjects.json').length,
    exams: require('../data/exams.json').length,
    questions: require('../data/questions.json').length
}

// cara pakai di route: demoGuard('users')
// di versi demo, data contoh tidak boleh diubah / dihapus. Data yang dibuat pengunjung sendiri boleh
const demoGuard = (table) => {
    return (req, res, next) => {
        try {
            const { id } = req.params
            const isVisitorData = Number(id) > totalSamples[table]

            if (process.env.DEMO_MODE === 'true' && !isVisitorData) {
                throw { name: "Forbidden", message: 'Sample data cannot be changed in demo mode' }
            }

            next()
        } catch (err) {
            next(err)
        }
    }
}

module.exports = demoGuard
