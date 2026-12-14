'use strict';
const {
  Model
} = require('sequelize');
module.exports = (sequelize, DataTypes) => {
  class Question extends Model {
    static associate(models) {
      Question.belongsTo(models.Exam, { foreignKey: "examId" })
      Question.hasMany(models.Answer, { foreignKey: "questionId" })
    }
  }
  Question.init({
    examId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      validate: {
        notNull: { msg: 'Exam is required' }
      }
    },
    type: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: 'pg',
      validate: {
        isIn: { args: [['pg', 'essay']], msg: 'Type must be pg or essay' }
      }
    },
    text: {
      type: DataTypes.TEXT,
      allowNull: false,
      validate: {
        notNull: { msg: 'Question text is required' },
        notEmpty: { msg: 'Question text is required' }
      }
    },
    imgUrl: DataTypes.STRING,
    optionA: DataTypes.TEXT,
    optionB: DataTypes.TEXT,
    optionC: DataTypes.TEXT,
    optionD: DataTypes.TEXT,
    optionE: DataTypes.TEXT,
    correctAnswer: DataTypes.STRING,
    point: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 1,
      validate: {
        isInt: { msg: 'Point must be a number' },
        min: { args: [1], msg: 'Point must be at least 1' }
      }
    }
  }, {
    sequelize,
    modelName: 'Question',
    validate: {
      multipleChoice() {
        if (this.type !== 'pg') {
          return
        }

        if (!this.optionA || !this.optionB || !this.optionC || !this.optionD) {
          throw new Error('Option A to D are required for multiple choice')
        }

        if (!['A', 'B', 'C', 'D', 'E'].includes(this.correctAnswer)) {
          throw new Error('Correct answer must be A, B, C, D, or E')
        }

        if (!this[`option${this.correctAnswer}`]) {
          throw new Error('Correct answer option is empty')
        }
      }
    }
  });
  return Question;
};
