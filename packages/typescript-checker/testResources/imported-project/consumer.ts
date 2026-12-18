import { TodoList } from './facade.js';

export const count: number = new TodoList().createTodoItem('a', 'b');
