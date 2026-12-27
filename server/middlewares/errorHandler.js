const errorHandler = (err, req, res, next) => {
    let status = 500
    let response = { message: 'Internal Server Error' }

    if (err.name === 'SequelizeValidationError' || err.name === 'SequelizeUniqueConstraintError') {
        status = 400
        response = {
            message: 'Validation error',
            errors: err.errors.map((el) => ({ field: el.path, message: el.message }))
        }
    }

    if (err.name === 'SequelizeDatabaseError' || err.name === 'SequelizeForeignKeyConstraintError') {
        status = 400
        response = { message: 'Invalid input' }
    }

    // body JSON rusak, contoh: { "name": }
    if (err.type === 'entity.parse.failed') {
        status = 400
        response = { message: 'Invalid input' }
    }

    // body lebih dari 100kb (import soal 1mb)
    if (err.type === 'entity.too.large') {
        status = 413
        response = { message: 'Request body is too large' }
    }

    if (err.name === 'BadRequest') {
        status = 400
        response = { message: err.message || 'Invalid input' }

        // contoh: daftar baris yang salah saat import Excel
        if (err.errors) {
            response.errors = err.errors
        }
    }

    if (err.name === 'MulterError') {
        status = 400
        // file Word (field "document") boleh sampai 5MB, file lain 2MB
        const maxSize = err.field === 'document' ? '5MB' : '2MB'
        response = { message: err.code === 'LIMIT_FILE_SIZE' ? `File size must be less than ${maxSize}` : 'Invalid file upload' }
    }

    if (err.name === 'LoginError') {
        status = 401
        response = { message: 'invalid username or email or password' }
    }

    if (err.name === 'Unauthorized' || err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
        status = 401
        response = { message: 'Please login first' }
    }

    if (err.name === 'Forbidden') {
        status = 403
        response = { message: err.message || 'You dont have any access' }
    }

    if (err.name === 'NetworkNotAllowed') {
        status = 403
        response = { message: 'Please connect to the school WiFi' }
    }

    if (err.name === 'TooManyRequests') {
        status = 429
        response = { message: 'Too many login attempts, please try again in 15 minutes' }
    }

    if (err.name === 'NotFound') {
        status = 404
        response = { message: 'Data not found' }
    }

    if (status === 500) {
        console.log(err)
    }

    res.status(status).json(response)
}

module.exports = errorHandler
