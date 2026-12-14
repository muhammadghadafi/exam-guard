// ALLOWED_IP di .env berisi awalan IP jaringan sekolah, pisahkan dengan koma
// contoh: ALLOWED_IP=192.168.1.,10.10.
// kalau kosong, pengecekan dilewati (untuk development)
const checkNetwork = (req, res, next) => {
    try {
        const allowedIp = process.env.ALLOWED_IP

        if (!allowedIp) {
            return next()
        }

        const clientIp = req.ip.replace('::ffff:', '')
        const allowedPrefixes = allowedIp.split(',').map((el) => el.trim()).filter(Boolean)
        const isAllowed = allowedPrefixes.some((prefix) => clientIp.startsWith(prefix))

        if (!isAllowed) {
            throw { name: "NetworkNotAllowed" }
        }

        next()
    } catch (err) {
        next(err)
    }
}

module.exports = checkNetwork
