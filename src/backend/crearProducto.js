import axios from 'axios';

export const crearProducto = (producto) => {
    return axios.post('http://localhost:8084/api/producto/registro', {
        name: producto.name,
        referencia: producto.referenci
    });

}