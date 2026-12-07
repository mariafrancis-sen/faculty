-- Demonstration material: sample SQL for practice.
CREATE TABLE student (
  roll_no INTEGER PRIMARY KEY,
  name    VARCHAR(50) NOT NULL,
  branch  VARCHAR(10)
);

INSERT INTO student VALUES (1, 'Sample Student A', 'CSE');
INSERT INTO student VALUES (2, 'Sample Student B', 'CSE');

SELECT name FROM student WHERE branch = 'CSE' ORDER BY name;
