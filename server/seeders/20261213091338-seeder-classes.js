'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const classes = require("../data/classes.json")
    classes.forEach((el) => {
      delete el.id
      el.updatedAt = el.createdAt = new Date()
    })

    await queryInterface.bulkInsert("Classes", classes, {})
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.bulkDelete("Classes", null, { truncate: true, cascade: true, restartIdentity: true })
  }
};
