module.exports = ({ _, assignTemplates, templates, commentIfDeactivated, wrapComment, wrapInQuotes }) => {
	const addLength = (type, length) => {
		return `${type}(${length})`;
	};

	const addScalePrecision = (type, precision, scale) => {
		if (_.isNumber(scale)) {
			return `${type}(${precision},${scale})`;
		} else {
			return `${type}(${precision})`;
		}
	};

	const addPrecision = (type, precision) => {
		if (_.isNumber(precision)) {
			return `${type}(${precision})`;
		}

		return type;
	};

	const addWithTimezone = (type, timezone) => {
		if (timezone) {
			return `${type} ${timezone}`;
		}

		return type;
	};

	const addTypeModifier = ({ type, typeModifier, srid }) => {
		const typeSrid = srid ? `, ${srid}` : ``;
		if (typeModifier && typeModifier !== '') {
			return `${type}(${typeModifier}${typeSrid})`;
		}
		return type;
	};
	const addArrayDecorator = (type, array_type) => {
		const arrayDecorator =
			array_type
				?.map(item => `[${item?.array_size_limit ?? ''}]`)
				.join('')
				.trim() || '';

		return `${type}${arrayDecorator}`;
	};

	const canHaveLength = type => ['char', 'varchar', 'bit', 'varbit'].includes(type);
	const canHavePrecision = type => ['numeric', 'decimal'].includes(type);
	const canHaveTimePrecision = type => ['time', 'timestamp'].includes(type);
	const canHaveScale = type => ['numeric', 'decimal'].includes(type);
	const canHaveTypeModifier = type => ['geography', 'geometry'].includes(type);

	const decorateType = (type, columnDefinition) => {
		if (canHaveLength(type) && _.isNumber(columnDefinition.length)) {
			type = addLength(type, columnDefinition.length);
		} else if (canHavePrecision(type) && canHaveScale(type) && _.isNumber(columnDefinition.precision)) {
			type = addScalePrecision(type, columnDefinition.precision, columnDefinition.scale);
		} else if (canHavePrecision(type) && _.isNumber(columnDefinition.precision)) {
			type = addPrecision(type, columnDefinition.precision);
		} else if (canHaveTypeModifier(type)) {
			type = addTypeModifier({
				type,
				typeModifier: columnDefinition.typeModifier,
				srid: columnDefinition.srid,
			});
		} else if (
			canHaveTimePrecision(type) &&
			(_.isNumber(columnDefinition.timePrecision) || columnDefinition.timezone)
		) {
			type = addWithTimezone(addPrecision(type, columnDefinition.timePrecision), columnDefinition.timezone);
		}

		return addArrayDecorator(type, columnDefinition.array_type);
	};

	const isString = type => ['char', 'varchar', 'text', 'bit', 'varbit'].includes(type);
	const isDateTime = type => ['date', 'time', 'timestamp', 'interval'].includes(type);

	const SQL_VALUE_FUNCTIONS = new Set([
		'current_date',
		'current_time',
		'current_timestamp',
		'localtime',
		'localtimestamp',
		'current_user',
		'session_user',
		'current_role',
		'null',
	]);

	// A value that starts like SQL is written as is: a function call (now() + interval '1 day'),
	// a parenthesized expression, or a quoted literal ('abc', E'it\'s', 'abc'::text).
	// Parentheses let the user force an expression and single quotes force a literal.
	const SQL_EXPRESSION_START = /^(?:[a-z_][\w$]*(?:\.[a-z_][\w$]*)?\(|\(|e?')/iu;

	const isEvaluatedDefault = defaultValue => {
		const value = _.trim(defaultValue);

		return SQL_VALUE_FUNCTIONS.has(_.toLower(value)) || SQL_EXPRESSION_START.test(value);
	};

	const decorateDefault = (type, defaultValue, isArrayType) => {
		if ((isString(type) || isDateTime(type)) && !isEvaluatedDefault(defaultValue) && !isArrayType) {
			return wrapComment(defaultValue);
		} else {
			return defaultValue;
		}
	};

	const getColumnComments = (tableName, columnDefinitions) => {
		return _.chain(columnDefinitions)
			.filter('comment')
			.map(columnData => {
				const comment = assignTemplates(templates.comment, {
					object: 'COLUMN',
					objectName: `${tableName}.${wrapInQuotes(columnData.name)}`,
					comment: wrapComment(columnData.comment),
				});

				return commentIfDeactivated(comment, columnData);
			})
			.join('\n')
			.value();
	};

	return {
		decorateType,
		decorateDefault,
		getColumnComments,
	};
};
