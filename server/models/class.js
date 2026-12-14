'use strict';
const {
  Model
} = require('sequelize');
module.exports = (sequelize, DataTypes) => {
  class Class extends Model {
    static associate(models) {
      Class.hasMany(models.User, { foreignKey: "classId" })
      Class.belongsToMany(models.Exam, { through: models.ExamClass, foreignKey: "classId", otherKey: "examId" })
    }
  }
  Class.init({
    name: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: { msg: 'Class name already exists' },
      validate: {
        notNull: { msg: 'Class name is required' },
        notEmpty: { msg: 'Class name is required' }
      }
    }
  }, {
    sequelize,
    modelName: 'Class',
  });
  return Class;
};
