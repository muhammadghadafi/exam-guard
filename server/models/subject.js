'use strict';
const {
  Model
} = require('sequelize');
module.exports = (sequelize, DataTypes) => {
  class Subject extends Model {
    static associate(models) {
      Subject.hasMany(models.Exam, { foreignKey: "subjectId" })
    }
  }
  Subject.init({
    name: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: { msg: 'Subject name already exists' },
      validate: {
        notNull: { msg: 'Subject name is required' },
        notEmpty: { msg: 'Subject name is required' }
      }
    }
  }, {
    sequelize,
    modelName: 'Subject',
  });
  return Subject;
};
