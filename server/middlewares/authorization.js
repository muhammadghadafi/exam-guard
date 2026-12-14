// cara pakai di route: authorization('Admin', 'Guru')
const authorization = (...roles) => {
    return (req, res, next) => {
        try {
            const { role } = req.loginInfo

            if (!roles.includes(role)) {
                throw { name: "Forbidden" }
            }

            next()
        } catch (err) {
            next(err)
        }
    }
}

module.exports = authorization
