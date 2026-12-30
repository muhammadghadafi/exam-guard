'use strict';
const {
  Model
} = require('sequelize');
module.exports = (sequelize, DataTypes) => {
  // gambar soal khusus versi demo, versi biasa memakai folder uploads/ (lihat helpers/imageStorage.js)
  class Image extends Model {
    static associate(models) {
    }
  }
  Image.init({
    fileName: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: true
    },
    data: {
      type: DataTypes.BLOB,
      allowNull: false
    }
  }, {
    sequelize,
    modelName: 'Image',
  });
  return Image;
};
