'use strict';
const {
  Model
} = require('sequelize');
const { hash } = require('../helpers/bcrypt')

module.exports = (sequelize, DataTypes) => {
  class User extends Model {
    static associate(models) {
      User.belongsTo(models.Class, { foreignKey: "classId" })
      User.hasMany(models.Exam, { foreignKey: "teacherId" })
      User.hasMany(models.Attempt, { foreignKey: "studentId" })
    }
  }
  User.init({
    name: {
      type: DataTypes.STRING,
      allowNull: false,
      validate: {
        notNull: { msg: 'Name is required' },
        notEmpty: { msg: 'Name is required' }
      }
    },
    username: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: { msg: 'Username already taken' },
      validate: {
        notNull: { msg: 'Username is required' },
        notEmpty: { msg: 'Username is required' }
      }
    },
    password: {
      type: DataTypes.STRING,
      allowNull: false,
      validate: {
        notNull: { msg: 'Password is required' },
        notEmpty: { msg: 'Password is required' },
        len: { args: [6], msg: 'Password must be at least 6 characters' }
      }
    },
    role: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: 'Siswa',
      validate: {
        isIn: { args: [['Admin', 'Guru', 'Siswa']], msg: 'Role must be Admin, Guru, or Siswa' }
      }
    },
    classId: DataTypes.INTEGER
  }, {
    sequelize,
    modelName: 'User',
    // password tidak pernah ikut terambil, kecuali pakai scope 'withPassword' (khusus login)
    defaultScope: {
      attributes: { exclude: ['password'] }
    },
    scopes: {
      withPassword: {
        attributes: { include: ['password'] }
      }
    },
    validate: {
      studentClass() {
        if (this.role === 'Siswa' && !this.classId) {
          throw new Error('Class is required for student')
        }
      }
    }
  });

  User.beforeCreate((user) => {
    user.password = hash(user.password)
  })

  User.beforeUpdate((user) => {
    if (user.changed('password')) {
      user.password = hash(user.password)
    }
  })

  return User;
};
