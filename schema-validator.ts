import Ajv, { ErrorObject, ValidateFunction } from "ajv";
import addFormats from "ajv-formats"
import { readFileSync } from "fs";
import { schemas } from "./schemas";

export type Schema = typeof schemas[number];

const validatorsBySchema = new WeakMap<object, ValidateFunction>();
const validatorsByName = new Map<Schema, ValidateFunction>();

/**
 * Compile a schema on first use, and reuse the result on later calls with the same schema object.
 *
 * Each schema has its own Ajv instance. An instance holds every schema it has compiled for as long as it lives, so a
 * shared one would never release schemas that callers build at runtime.
 */
function getValidator(schema: object): ValidateFunction {
  let validator = validatorsBySchema.get(schema);

  if (!validator) {
    const ajv = new Ajv({ removeAdditional: true, allErrors: true });
    addFormats(ajv);
    ajv.addKeyword('tsEnumNames');

    validator = ajv.compile(schema);
    validatorsBySchema.set(schema, validator);
  }

  return validator;
}

function getValidatorByName(schemaName: Schema): ValidateFunction {
  let validator = validatorsByName.get(schemaName);

  if (!validator) {
    validator = getValidator(JSON.parse(
      readFileSync(`${__dirname}/json-schemas/${schemaName}`, "utf8")
    ));
    validatorsByName.set(schemaName, validator);
  }

  return validator;
}

/**
 * Validate an object according to a JSON schema
 * @param {Schema} schemaName `enum` - the name of the JSON schema to validate against
 * @param {object} objectToValidate `object` - the object to validate
 * @param {boolean | undefined} returnErrors `boolean` - Optional. Toggles between returning a boolean or the validation errors. Defaults to false.
 * @param {boolean | undefined} logErrors `boolean` - Optional. Toggles the logging of errors to the console. Defaults to false.
 * @returns {boolean | ErrorObject[]}`boolean | validationErrors`, depending on `returnErrors` flag.
 */
export function isValidObject<B extends boolean | undefined>(
  schemaName: Schema,
  objectToValidate: object
): boolean;
export function isValidObject<B extends boolean | undefined>(
  schemaName: Schema,
  objectToValidate: object,
  returnErrors: B
): B extends false ? boolean : ErrorObject[];
export function isValidObject<B extends boolean | undefined>(
  schemaName: Schema,
  objectToValidate: object,
  returnErrors: B,
  logErrors: boolean | undefined
): B extends false ? boolean : ErrorObject[];
export function isValidObject<B extends boolean | undefined>(
  schemaName: Schema,
  objectToValidate: object,
  returnErrors?: B,
  logErrors = false
): boolean | ErrorObject[] {
  const validateFunction = getValidatorByName(schemaName);
  const isValid = validateFunction(objectToValidate);

  if (logErrors && validateFunction.errors) {
    console.error(validateFunction.errors);
  }

  if (returnErrors) {
    return validateFunction.errors ?? [];
  }

  return isValid;
}

export function validate<B extends boolean | undefined>(
    schemaObject: object,
    objectToValidate: object,
    returnErrors: B,
    logErrors = false
) {
  const validateFunction = getValidator(schemaObject);
  const isValid = validateFunction(objectToValidate);

  if (logErrors && validateFunction.errors) {
    console.error(validateFunction.errors);
  }

  if (returnErrors) {
    return validateFunction.errors ?? [];
  }

  return isValid;
}
