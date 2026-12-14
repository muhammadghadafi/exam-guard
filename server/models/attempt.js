'use strict';
const {
  Model
} = require('sequelize');
module.exports = (sequelize, DataTypes) => {
  class Attempt extends Model {
    static associate(models) {
      Attempt.belongsTo(models.Exam, { foreignKey: "examId" })
      Attempt.belongsTo(models.User, { foreignKey: "studentId", as: "Student" })
      Attempt.hasMany(models.Answer, { foreignKey: "attemptId" })
      Attempt.hasMany(models.Violation, { foreignKey: "attemptId" })
    }
  }
  Attempt.init({
    examId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      validate: {
        notNull: { msg: 'Exam is required' }
      }
    },
    studentId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      validate: {
        notNull: { msg: 'Student is required' }
      }
    },
    startedAt: {
      type: DataTypes.DATE,
      allowNull: false,
      validate: {
        notNull: { msg: 'Start time is required' }
      }
    },
    finishedAt: DataTypes.DATE,
    score: DataTypes.FLOAT,
    status: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: 'ongoing',
      validate: {
        isIn: { args: [['ongoing', 'finished', 'locked']], msg: 'Invalid status' }
      }
    },
    violationCount: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0
    },
    questionOrder: DataTypes.JSON
  }, {
    sequelize,
    modelName: 'Attempt',
  });
  return Attempt;
};
