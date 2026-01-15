
const database = 'roomverse';
const collection = 'properties';

use(database);

console.log(`Using database: '${database}', collection: '${collection}'.`);

db.getCollection(collection).find({});


