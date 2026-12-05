let tasks = {};

export function init(taskList) {
    tasks = { ...taskList };
}

// Adds a task to the tasks object
export function addTask(name, action) {
    tasks[name] = action;
}

// Finds the first task name in args and returns it with the args after it
export function getCurrentTask(args) {
    const index = args.findIndex(arg => tasks[arg]);

    if (index === -1) {
        return { taskName: '', plainArgs: [] };
    }

    return { taskName: args[index], plainArgs: args.slice(index + 1) };
}

// Runs specified task
export async function runTask(taskName, ...args) {
    return await tasks[taskName](...args);
}
