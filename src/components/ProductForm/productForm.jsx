import React from 'react';
import styles from './productForm.css';
import { crearProducto } from '../../backend/crearProducto';

export const ProductForm = (producto, isEdit) => {

    const validarTamano = () => {
        if(producto.nombre === 'limpion') producto.precio = 5000;

        producto.precio = 15000;
    }

    const creameMiProducto = (producto) => {
        crearProducto(producto);
    }

    return (
        <Text validations={minLength: 1, maxLength: 100, required: true}></Text>
        <Sidebar />
        <Cabecera 
            nombreComponente={isEdit ? 'Editar producto' : 'Crear Producto'}
        />
        <div styles={styles['titulo']}>
        <h1>Formulario de creación de producto</h1>
        </div>
        <button onClick=validarTamano>crear produyco</button>
        
    )
}