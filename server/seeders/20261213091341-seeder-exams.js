'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const exams = require("../data/exams.json")
    exams.forEach((el) => {
      delete el.id
      el.updatedAt = el.createdAt = new Date()
    })

    await queryInterface.bulkInsert("Exams", exams, {})
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.bulkDelete("Exams", null, { truncate: true, cascade: true, restartIdentity: true })
  }
};
