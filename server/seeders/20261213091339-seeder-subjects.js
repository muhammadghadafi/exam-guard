'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const subjects = require("../data/subjects.json")
    subjects.forEach((el) => {
      delete el.id
      el.updatedAt = el.createdAt = new Date()
    })

    await queryInterface.bulkInsert("Subjects", subjects, {})
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.bulkDelete("Subjects", null, { truncate: true, cascade: true, restartIdentity: true })
  }
};
