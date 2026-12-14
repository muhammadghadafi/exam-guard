'use strict';
const {
  Model
} = require('sequelize');
module.exports = (sequelize, DataTypes) => {
  class Answer extends Model {
    static associate(models) {
      Answer.belongsTo(models.Attempt, { foreignKey: "attemptId" })
      Answer.belongsTo(models.Question, { foreignKey: "questionId" })
    }
  }
  Answer.init({
    attemptId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      validate: {
        notNull: { msg: 'Attempt is required' }
      }
    },
    questionId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      validate: {
        notNull: { msg: 'Question is required' }
      }
    },
    answer: DataTypes.TEXT,
    score: {
      type: DataTypes.FLOAT,
      validate: {
        min: { args: [0], msg: 'Score cannot be negative' }
      }
    }
  }, {
    sequelize,
    modelName: 'Answer',
  });
  return Answer;
};
