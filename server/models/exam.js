'use strict';
const {
  Model
} = require('sequelize');
module.exports = (sequelize, DataTypes) => {
  class Exam extends Model {
    static associate(models) {
      Exam.belongsTo(models.Subject, { foreignKey: "subjectId" })
      Exam.belongsTo(models.User, { foreignKey: "teacherId", as: "Teacher" })
      Exam.belongsToMany(models.Class, { through: models.ExamClass, foreignKey: "examId", otherKey: "classId" })
      Exam.hasMany(models.Question, { foreignKey: "examId" })
      Exam.hasMany(models.Attempt, { foreignKey: "examId" })
    }
  }
  Exam.init({
    title: {
      type: DataTypes.STRING,
      allowNull: false,
      validate: {
        notNull: { msg: 'Title is required' },
        notEmpty: { msg: 'Title is required' }
      }
    },
    subjectId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      validate: {
        notNull: { msg: 'Subject is required' }
      }
    },
    teacherId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      validate: {
        notNull: { msg: 'Teacher is required' }
      }
    },
    duration: {
      type: DataTypes.INTEGER,
      allowNull: false,
      validate: {
        notNull: { msg: 'Duration is required' },
        isInt: { msg: 'Duration must be a number' },
        min: { args: [1], msg: 'Duration must be at least 1 minute' }
      }
    },
    startTime: {
      type: DataTypes.DATE,
      allowNull: false,
      validate: {
        notNull: { msg: 'Start time is required' },
        isDate: { msg: 'Invalid start time' }
      }
    },
    endTime: {
      type: DataTypes.DATE,
      allowNull: false,
      validate: {
        notNull: { msg: 'End time is required' },
        isDate: { msg: 'Invalid end time' }
      }
    },
    token: DataTypes.STRING,
    tokenUpdatedAt: DataTypes.DATE,
    maxViolation: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 3,
      validate: {
        isInt: { msg: 'Max violation must be a number' },
        min: { args: [1], msg: 'Max violation must be at least 1' }
      }
    },
    isShuffle: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true
    }
  }, {
    sequelize,
    modelName: 'Exam',
    validate: {
      timeRange() {
        if (this.startTime && this.endTime && new Date(this.endTime) <= new Date(this.startTime)) {
          throw new Error('End time must be after start time')
        }
      }
    }
  });
  return Exam;
};
