import childProcess from 'node:child_process';

// Returns a promise with specified registry entry value
export async function get(key, value) {

    const query = childProcess.spawn(
        'REG',
        ['QUERY', `"${key}"`, '/v', `"${value}"`],
        { windowsVerbatimArguments: true }
    );

    let result = '';

    query.stdout.on('data', data => {
        result += String(data);
    });

    return await new Promise((resolve, reject) => {

        query.on('error', reject);

        query.on('close', code => {

            if (code || !result) {
                reject(new Error(`REG QUERY exited with code ${code}`));
                return;
            }

            try {
                resolve(result.split('\r\n')[2].split('    ')[3]);
            }
            catch {
                reject(new Error(`Unexpected REG QUERY output:\n${result}`));
            }
        });
    });
}
