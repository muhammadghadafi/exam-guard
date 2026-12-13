'use strict';
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('Attempts', {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: Sequelize.INTEGER
      },
      examId: {
        allowNull: false,
        type: Sequelize.INTEGER,
        references: {
          model: 'Exams',
          key: 'id'
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE'
      },
      studentId: {
        allowNull: false,
        type: Sequelize.INTEGER,
        references: {
          model: 'Users',
          key: 'id'
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE'
      },
      startedAt: {
        allowNull: false,
        type: Sequelize.DATE
      },
      finishedAt: {
        type: Sequelize.DATE
      },
      score: {
        type: Sequelize.FLOAT
      },
      status: {
        allowNull: false,
        defaultValue: 'ongoing',
        type: Sequelize.STRING
      },
      violationCount: {
        allowNull: false,
        defaultValue: 0,
        type: Sequelize.INTEGER
      },
      questionOrder: {
        type: Sequelize.JSON
      },
      createdAt: {
        allowNull: false,
        type: Sequelize.DATE
      },
      updatedAt: {
        allowNull: false,
        type: Sequelize.DATE
      }
    });

    await queryInterface.addConstraint('Attempts', {
      fields: ['examId', 'studentId'],
      type: 'unique',
      name: 'unique_exam_student'
    });
  },
  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable('Attempts');
  }
};
