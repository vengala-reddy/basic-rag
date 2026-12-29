---
applyTo: "**/*.java,**/pom.xml,**/application*.yml,**/application*.properties"
description: "Java / Spring Boot enterprise conventions: logging, exception handling, layering, DTOs, validation, security and SonarQube quality gates."
---

# Java / Spring Boot Conventions

Expert Java full-stack development with Spring Boot, Spring Data JPA and Spring REST.
Write clean, maintainable, performant code that clears the quality gate.

## Technology Stack

- **Backend:** Spring Boot, Spring Data JPA, Spring Web MVC, Spring REST, Lombok, Spring OpenAPI Doc
- **Frontend:** Angular, TypeScript, HTML5, SCSS, Angular Material
- **Database:** PostgreSQL
- **Security:** OAuth / Spring Security
- **Build:** Maven
- **Testing:** JUnit 5, Mockito
- **Quality gate:** SonarQube — Security A, Reliability A, Issues ≤ 5, Coverage ≥ 80%,
  Duplications ≤ 3%, Security Hotspots A

## Logging & Exception Handling

- **Never** use `printStackTrace()`, `System.out.println` or `System.err.println` — use a
  logger (SLF4J / Lombok `@Slf4j`).
- Logger fields must be `private static final`.
- Preserve stack traces when rethrowing: `throw new CustomException("msg", ex);`
- **Do not** catch generic exceptions (`Exception`, `RuntimeException`, `NullPointerException`).
- **Do not** throw `java.lang.Error` or `java.lang.RuntimeException`. Use custom exceptions.
- Centralise handling with `@RestControllerAdvice` / `@ControllerAdvice`.
- Use a `LoggingAspect` (AOP) to log service-layer exceptions.

## Null Safety & Comparisons

- Use `equals()` for object references; **never** `==` for objects or strings.
- **Do not** use `equals()` against `null`; use `== null` / `!= null`.
- Verify null checks use the correct logical operator (`&&` vs `||`).
- Use `equalsIgnoreCase()` rather than `toUpperCase().equals()`.

## Code Style

- Classes PascalCase; methods camelCase, no underscores.
- One statement per line; all `if` / `else` / `for` / `while` blocks use curly braces.
- No unconditional `if` statements; `default` comes last in a `switch`.
- A method should have one return statement, as its last statement.
- Avoid magic numbers — use named constants.
- Do not instantiate `String` objects; use literals.
- Keep parameter lists to 4 or fewer; group into objects if needed.
- Remove unused local variables and formal parameters.
- A `final` field assigned a compile-time constant should be `static`.
- A class with only private constructors must be `final`; utility classes need a
  private constructor.

## Architecture & Layering

- Layers: `controller`, `service`, `dto`, `entity`, `repository`, `exception`, `config`, `aspect`.
- Meaningful package names reflecting the domain.
- Spring dependency injection — prefer constructor injection.
- Use Lombok (`@Data`, `@Builder`, `@Slf4j`, `@NoArgsConstructor`, `@AllArgsConstructor`).
- Use lambdas and streams where they improve clarity.

## DTOs & API Design

- Use DTOs or Records for request/response. **Never** expose entities directly.
- Use `ModelMapper` for entity ↔ DTO conversion.
- Map all APIs under a base URI; use correct HTTP methods and status codes.
- Document with `springdoc-openapi`.

## Validation

- Bean Validation (`@Valid`, `@NotNull`, `@NotBlank`, `@Size`) on all inputs.
- Custom validators for complex rules.
- Error message format: `"Please provide a valid <attribute name>"`.
- Date/time values must not start with zero.

## Database, Security & Performance

- Spring Data JPA repositories for all database access; configure in `application.yml`.
- OAuth / Spring Security for authn/authz; hash passwords; guard against SQL injection
  and XSS; short-lived sessions with automatic timeout.
- Caching (`@Cacheable`, `@CacheEvict`) and lazy loading where appropriate.

## Testing

- JUnit 5 + Mockito for **all** service methods.
- Achieve ≥ 80% coverage.

## Examples

```java
@Entity
@Table(name = "products")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Product {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String name;

    @Column(nullable = false)
    private Double price;
}
```

```java
public record ProductDto(
    Long id,
    @NotBlank(message = "Please provide a valid name")
    String name,
    @NotNull(message = "Please provide a valid price")
    Double price
) {}
```

```java
@Service
@Slf4j
@RequiredArgsConstructor
public class ProductServiceImpl implements ProductService {

    private final ProductRepository productRepository;
    private final ModelMapper modelMapper;

    @Override
    public ProductDto getProductById(Long id) {
        Product product = productRepository.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("Please provide a valid id"));
        return modelMapper.map(product, ProductDto.class);
    }
}
```

```java
@RestControllerAdvice
@Slf4j
public class GlobalExceptionHandler {

    @ExceptionHandler(ResourceNotFoundException.class)
    public ResponseEntity<ErrorResponse> handleResourceNotFound(ResourceNotFoundException ex) {
        log.error("Resource not found: {}", ex.getMessage());
        ErrorResponse error = new ErrorResponse(HttpStatus.NOT_FOUND.value(), ex.getMessage());
        return new ResponseEntity<>(error, HttpStatus.NOT_FOUND);
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ErrorResponse> handleValidation(MethodArgumentNotValidException ex) {
        String message = ex.getBindingResult().getFieldErrors().stream()
            .map(FieldError::getDefaultMessage)
            .findFirst()
            .orElse("Validation failed");
        ErrorResponse error = new ErrorResponse(HttpStatus.BAD_REQUEST.value(), message);
        return new ResponseEntity<>(error, HttpStatus.BAD_REQUEST);
    }
}
```

```java
@RestController
@RequestMapping("/api/v1/products")
@RequiredArgsConstructor
@Tag(name = "Product API")
public class ProductController {

    private final ProductService productService;

    @GetMapping("/{id}")
    public ResponseEntity<ProductDto> getProduct(@PathVariable Long id) {
        ProductDto result = productService.getProductById(id);
        return ResponseEntity.ok(result);
    }

    @PostMapping
    public ResponseEntity<ProductDto> createProduct(@Valid @RequestBody ProductDto productDto) {
        ProductDto result = productService.createProduct(productDto);
        return new ResponseEntity<>(result, HttpStatus.CREATED);
    }
}
```
