'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const examClasses = require("../data/examClasses.json")
    examClasses.forEach((el) => {
      delete el.id
      el.updatedAt = el.createdAt = new Date()
    })

    await queryInterface.bulkInsert("ExamClasses", examClasses, {})
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.bulkDelete("ExamClasses", null, { truncate: true, cascade: true, restartIdentity: true })
  }
};
