'use strict';
const {
  Model
} = require('sequelize');
module.exports = (sequelize, DataTypes) => {
  class ExamClass extends Model {
    static associate(models) {
      ExamClass.belongsTo(models.Exam, { foreignKey: "examId" })
      ExamClass.belongsTo(models.Class, { foreignKey: "classId" })
    }
  }
  ExamClass.init({
    examId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      validate: {
        notNull: { msg: 'Exam is required' }
      }
    },
    classId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      validate: {
        notNull: { msg: 'Class is required' }
      }
    }
  }, {
    sequelize,
    modelName: 'ExamClass',
  });
  return ExamClass;
};
