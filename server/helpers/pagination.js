// ambil page & limit dari query, contoh: ?page=2&limit=10
const getPagination = (query) => {
    const { page = 1, limit = 10 } = query

    const currentPage = Number(page)
    const parsedLimit = Number(limit)

    if (!Number.isInteger(currentPage) || currentPage < 1) {
        throw { name: "BadRequest", message: 'Page must be a positive number' }
    }

    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 100) {
        throw { name: "BadRequest", message: 'Limit must be between 1 and 100' }
    }

    return {
        limit: parsedLimit,
        offset: (currentPage - 1) * parsedLimit,
        currentPage
    }
}

module.exports = { getPagination }
