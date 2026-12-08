const { describe, it } = require('node:test');
const assert = require('node:assert');
const _ = require('lodash');
const {
	getModifyPkConstraintsScriptDtos,
} = require('../forward_engineering/alterScript/alterScriptHelpers/entityHelpers/primaryKeyHelper');

const app = { require: name => require(name) };
const ddlProvider = require('../forward_engineering/ddlProvider/ddlProvider')(null, null, app);

const properties = {
	a: { GUID: 'guid-a', isActivated: true },
	b: { GUID: 'guid-b', isActivated: true },
	c: { GUID: 'guid-c', isActivated: true },
	d: { GUID: 'guid-d', isActivated: true },
};

const keysInReverseTableOrder = [{ keyId: 'guid-c' }, { keyId: 'guid-a' }];
const includeInReverseTableOrder = [{ keyId: 'guid-d' }, { keyId: 'guid-b' }];

const getCollection = keyCompMod => ({
	isActivated: true,
	compMod: { keyspaceName: 'public' },
	role: {
		code: 't',
		isActivated: true,
		properties,
		compMod: keyCompMod,
	},
});

const getScript = collection =>
	getModifyPkConstraintsScriptDtos(
		_,
		ddlProvider,
	)(collection)
		.flatMap(({ scripts }) => scripts.map(({ script }) => script))
		.join('\n');

describe('Primary keys in ALTER scripts', () => {
	it('lists composite primary key and INCLUDE columns in key order, not table order', () => {
		const collection = getCollection({
			primaryKey: {
				old: [],
				new: [
					{
						constraintName: 'pk_t',
						compositePrimaryKey: keysInReverseTableOrder,
						indexInclude: includeInReverseTableOrder,
					},
				],
			},
		});

		const script = getScript(collection);

		assert.match(script, /PRIMARY KEY \(c, a\)/);
		assert.match(script, /INCLUDE \(d, b\)/);
	});

	it('lists the INCLUDE columns of a single-column primary key in key order', () => {
		const collection = getCollection({});
		collection.properties = {
			a: {
				...properties.a,
				primaryKey: true,
				compMod: { oldField: { name: 'a', primaryKey: false } },
				primaryKeyOptions: [{ constraintName: 'pk_a', indexInclude: includeInReverseTableOrder }],
			},
		};

		const script = getScript(collection);

		assert.match(script, /PRIMARY KEY \(a\)/);
		assert.match(script, /INCLUDE \(d, b\)/);
	});

	it('leaves out a key column that no longer exists in the table', () => {
		const collection = getCollection({
			primaryKey: {
				old: [],
				new: [
					{
						constraintName: 'pk_t',
						compositePrimaryKey: [{ keyId: 'guid-c' }, { keyId: 'guid-deleted' }, { keyId: 'guid-a' }],
					},
				],
			},
		});

		const script = getScript(collection);

		assert.match(script, /PRIMARY KEY \(c, a\)/);
	});
});
