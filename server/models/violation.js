'use strict';
const {
  Model
} = require('sequelize');
module.exports = (sequelize, DataTypes) => {
  class Violation extends Model {
    static associate(models) {
      Violation.belongsTo(models.Attempt, { foreignKey: "attemptId" })
    }
  }
  Violation.init({
    attemptId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      validate: {
        notNull: { msg: 'Attempt is required' }
      }
    },
    type: {
      type: DataTypes.STRING,
      allowNull: false,
      validate: {
        notNull: { msg: 'Violation type is required' },
        isIn: { args: [['tab', 'fullscreen', 'blur']], msg: 'Violation type must be tab, fullscreen, or blur' }
      }
    }
  }, {
    sequelize,
    modelName: 'Violation',
  });
  return Violation;
};
