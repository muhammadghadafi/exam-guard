'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const questions = require("../data/questions.json")
    questions.forEach((el) => {
      delete el.id
      el.updatedAt = el.createdAt = new Date()
    })

    await queryInterface.bulkInsert("Questions", questions, {})
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.bulkDelete("Questions", null, { truncate: true, cascade: true, restartIdentity: true })
  }
};
