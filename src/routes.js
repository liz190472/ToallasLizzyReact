import ProductForm from './components/ProductForm/productForm';

export const routes = [
    {
        path: '/producto',
        component: ProductForm
    },
    {
        path: '/producto/:id',
        component: ProductForm
    },
    {
        path: '/productos',
        component: ProductList
    }
]