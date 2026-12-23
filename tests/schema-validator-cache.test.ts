import Ajv from "ajv";
import { schemas } from "../schemas";

const mockReadFileSync = jest.fn(jest.requireActual("fs").readFileSync);
jest.mock("fs", () => ({ ...jest.requireActual("fs"), readFileSync: (...args: unknown[]) => mockReadFileSync(...args) }));

const PSV_SKELETON = "v3/tech-record/get/psv/skeleton/index.json";
const CAR_SKELETON = "v3/tech-record/put/car/skeleton/index.json";

const schemaReads = () => mockReadFileSync.mock.calls.map(([path]) => String(path)).filter((path) => path.includes("/json-schemas/"));

describe("compiled schema cache", () => {
    let validator: typeof import("../schema-validator");
    let compile: jest.SpyInstance;

    beforeEach(() => {
        mockReadFileSync.mockClear();
        compile = jest.spyOn(Ajv.prototype, "compile");
        jest.isolateModules(() => {
            // Keep the spied Ajv, but start with an empty cache
            jest.doMock("ajv", () => ({ __esModule: true, default: Ajv }));
            validator = require("../schema-validator");
        });
    });

    afterEach(() => {
        compile.mockRestore();
        jest.dontMock("ajv");
    });

    it("should not read or compile anything on import", () => {
        expect(compile).not.toHaveBeenCalled();
        expect(schemaReads()).toEqual([]);
    });

    it("should read and compile once per schema name in isValidObject", () => {
        validator.isValidObject(PSV_SKELETON, {});
        validator.isValidObject(PSV_SKELETON, {}, true);
        validator.isValidObject(CAR_SKELETON, {});
        validator.isValidObject(PSV_SKELETON, {});

        expect(compile).toHaveBeenCalledTimes(2);
        expect(schemaReads()).toHaveLength(2);
    });

    it("should compile once per schema object in validate", () => {
        const text = { type: "object", properties: { a: { type: "string" } } };
        const number = { type: "object", properties: { a: { type: "number" } } };

        expect(validator.validate(text, { a: "x" }, false)).toBe(true);
        expect(validator.validate(number, { a: "x" }, false)).toBe(false);
        expect(validator.validate(text, { a: "y" }, false)).toBe(true);
        expect(validator.validate(text, { a: 1 }, false)).toBe(false);

        expect(compile).toHaveBeenCalledTimes(2);
    });

    it("should accept different schema objects with the same $id", () => {
        expect(validator.validate({ $id: "same", type: "string" }, "x" as never, false)).toBe(true);
        expect(validator.validate({ $id: "same", type: "number" }, "x" as never, false)).toBe(false);
    });

    it("should not change errors that an earlier call returned", () => {
        const first = validator.isValidObject(CAR_SKELETON, {}, true);
        const copy = structuredClone(first);

        validator.isValidObject(CAR_SKELETON, { vin: "testVIN" }, true);
        validator.isValidObject(CAR_SKELETON, {
            vin: "testVIN",
            techRecord_vehicleType: "car",
            techRecord_statusCode: "provisional",
            techRecord_reasonForCreation: "test",
        }, true);

        expect(first).toHaveLength(4);
        expect(first).toEqual(copy);
    });

    it("should still remove additional properties when the compiled schema is reused", () => {
        const first = { foo: "bar" };
        const second = { foo: "bar" };

        validator.isValidObject(PSV_SKELETON, first);
        validator.isValidObject(PSV_SKELETON, second);

        expect(first).toEqual({});
        expect(second).toEqual({});
    });

    it("should compile every published schema", () => {
        const warn = jest.spyOn(console, "warn").mockImplementation();

        for (const schema of schemas) {
            expect(() => validator.isValidObject(schema, {})).not.toThrow();
        }

        expect(compile).toHaveBeenCalledTimes(schemas.length);
        warn.mockRestore();
    });
});
